/**
 * API Server
 * 
 * Express server for secure API endpoints.
 * Lambda-compatible handler wrapper.
 */

import express, { Request, Response, NextFunction } from 'express';
import { loadConfig } from '../config.js';
import { initDatabase } from '../db.js';
import { logger } from '../utils/logger.js';
import { APIError } from '../utils/errors.js';
import metricsRoutes from './routes/metrics.js';
import skuRoutes from './routes/sku.js';
import ordersRoutes from './routes/orders.js';

const app = express();

// Middleware
app.use(express.json());

// CORS middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const config = loadConfig();
  const origin = req.headers.origin;
  
  if (config.corsOrigin && origin && origin !== config.corsOrigin) {
    return res.status(403).json({ error: 'CORS policy violation' });
  }
  
  if (config.corsOrigin) {
    res.setHeader('Access-Control-Allow-Origin', config.corsOrigin);
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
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

// Apply auth to all routes
app.use(authenticate);

// Routes
app.use('/metrics', metricsRoutes);
app.use('/sku', skuRoutes);
app.use('/orders', ordersRoutes);

// Health check (no auth required)
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handling
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  logger.error('API error', err, { path: req.path, method: req.method });
  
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

// Lambda handler
export async function handler(event: any, context: any) {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  // Convert API Gateway event to Express request
  const { createServer } = await import('http');
  const server = createServer(app);
  
  // For Lambda, we need to use a different approach
  // This is a simplified version - in production, use @vendia/serverless-express
  return new Promise((resolve) => {
    const req = {
      method: event.httpMethod || 'GET',
      url: event.path || '/',
      headers: (event.headers || {}) as Record<string, string>,
      body: event.body ? JSON.parse(event.body) : {},
    };
    
    const res = {
      statusCode: 200,
      headers: {} as Record<string, string>,
      body: '',
      setHeader: (name: string, value: string) => {
        res.headers[name] = value;
      },
      json: (data: any) => {
        res.body = JSON.stringify(data);
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: res.body,
        });
      },
    };
    
    app(req as any, res as any, () => {
      res.statusCode = 404;
      res.json({ error: 'Not found' });
    });
  });
}

// For local development
if (process.env.NODE_ENV !== 'production') {
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  const port = process.env.PORT || 3001;
  app.listen(port, () => {
    logger.info(`API server listening on port ${port}`);
  });
}

export default app;

