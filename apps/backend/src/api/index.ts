/**
 * API Server
 * 
 * Express server for secure API endpoints.
 * Lambda-compatible handler wrapper.
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import express, { Request, Response, NextFunction } from 'express';
import { loadConfig } from '../config.js';
import { initDatabase } from '../db.js';
import { logger } from '../utils/logger.js';
import { APIError } from '../utils/errors.js';
import { reportBug, createBugReport } from '../utils/bugReporter.js';
import metricsRoutes from './routes/metrics.js';
import skuRoutes from './routes/sku.js';
import ordersRoutes from './routes/orders.js';
import customersRoutes from './routes/customers.js';
import credentialsRoutes from './routes/credentials.js';

const app = express();

// Middleware
app.use(express.json());

// CORS middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const config = loadConfig();
  const origin = req.headers.origin;
  const isProduction = process.env.NODE_ENV === 'production';
  
  // In production, require CORS_ORIGIN to be set for security
  if (isProduction && !config.corsOrigin) {
    logger.warn('CORS_ORIGIN not set in production - this is a security risk', {
      context: 'api.cors',
      environment: 'production',
    });
    // Still allow the request but log the warning
    // In strict mode, you might want to return an error here
  }
  
  if (config.corsOrigin && origin && origin !== config.corsOrigin) {
    return res.status(403).json({ error: 'CORS policy violation' });
  }
  
  if (config.corsOrigin) {
    res.setHeader('Access-Control-Allow-Origin', config.corsOrigin);
  } else {
    // Only allow '*' in development
    if (isProduction) {
      logger.warn('Allowing all origins in production (CORS_ORIGIN not set)', {
        context: 'api.cors',
        environment: 'production',
      });
    }
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  
  next();
});

// Authentication middleware
function authenticate(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  const config = loadConfig();
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new APIError('Missing or invalid Authorization header', 401);
  }
  
  const token = authHeader.substring(7);
  if (token !== config.apiAuthToken) {
    throw new APIError('Invalid API token', 401);
  }
  
  next();
}

// Health check (no auth required) - must be before auth middleware
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Apply auth to all other routes
app.use(authenticate);

// Routes
app.use('/metrics', metricsRoutes);
app.use('/sku', skuRoutes);
app.use('/orders', ordersRoutes);
app.use('/customers', customersRoutes);
app.use('/credentials', credentialsRoutes);

// Request timing middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const startTime = Date.now();
  
  res.on('finish', async () => {
    const duration = Date.now() - startTime;
    
    // Track API metrics
    try {
      const { trackAPIMetrics } = await import('../monitoring/cloudwatch.js');
      await trackAPIMetrics(req.path, res.statusCode, duration);
    } catch {
      // Ignore CloudWatch failures
    }
  });
  
  next();
});

// Error handling
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  logger.error('API error', err, { path: req.path, method: req.method });
  
  // Track error metrics (async, don't await)
  import('../monitoring/cloudwatch.js').then(({ putMetric }) => {
    putMetric('API.Errors', 1, 'Count', { Endpoint: req.path, StatusCode: String(res.statusCode) });
  }).catch(() => {
    // Ignore
  });
  
  // Auto-report bugs (async, don't await - fire and forget)
  // Only report non-authentication errors to avoid spam
  if (!(err instanceof APIError && err.statusCode === 401)) {
    const bugReport = createBugReport(err, {
      path: req.path,
      method: req.method,
      userAgent: req.headers['user-agent'],
      ip: req.ip || req.headers['x-forwarded-for'] as string || req.socket.remoteAddress,
      requestBody: req.body && Object.keys(req.body).length > 0 ? req.body : undefined,
      queryParams: req.query && Object.keys(req.query).length > 0 ? req.query : undefined,
    });
    
    // Report bug asynchronously (don't block response)
    reportBug(bugReport).catch((reportError) => {
      logger.error('Failed to report bug', reportError as Error);
    });
  }
  
  if (err instanceof APIError) {
    return res.status(err.statusCode).json({
      success: false,
      error: err.message,
    });
  }
  
  res.status(500).json({
    success: false,
    error: 'Internal server error',
  });
});

// Lambda handler using serverless-express
let serverlessExpress: any = null;

async function getServerlessExpress() {
  if (!serverlessExpress) {
    const { default: serverless } = await import('@vendia/serverless-express');
    serverlessExpress = serverless({ app });
  }
  return serverlessExpress;
}

export async function handler(event: any, context: any) {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  const serverless = await getServerlessExpress();
  return serverless(event, context);
}

// For local development
if (process.env.NODE_ENV !== 'production') {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  const port = process.env.PORT || 3002;
  app.listen(port, () => {
    logger.info(`API server listening on port ${port}`);
  });
}

export default app;

