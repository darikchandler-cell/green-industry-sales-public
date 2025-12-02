/**
 * Database Test API Route
 * GET /api/test-db - Comprehensive database connection diagnostics
 * 
 * Provides detailed diagnostics including:
 * - Environment variable validation
 * - Connection health check
 * - Query execution test
 * - Connection retry test
 * - Actionable error messages and recovery steps
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, testConnection, ensureDatabaseConnection } from '@/lib/db';
import { protectAPI } from '../middleware';
import { logger } from '@/lib/logger';

// Ensure this route uses Node.js runtime (not Edge) for Neon compatibility
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  const diagnostics: Record<string, unknown> = {};
  const startTime = Date.now();

  try {
    // Test 1: Environment Variable Check
    const hasConnectionString = !!process.env.NEON_DATABASE_URL;
    const connectionString = process.env.NEON_DATABASE_URL || '';
    const connectionStringLength = connectionString.length;
    const connectionStringPrefix = connectionString.substring(0, 20) || 'not set';
    
    // Check for common alternative environment variable names
    const hasDatabaseUrl = !!process.env.DATABASE_URL;
    const hasPostgresUrl = !!process.env.POSTGRES_URL;
    
    // Validate connection string format if present
    let connectionStringValid = false;
    let connectionStringError = null;
    if (hasConnectionString) {
      if (connectionString.startsWith('postgresql://') || connectionString.startsWith('postgres://')) {
        connectionStringValid = true;
      } else {
        connectionStringValid = false;
        connectionStringError = 'Connection string must start with postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requirestgres://';
      }
    }

    diagnostics.environment = {
      hasConnectionString,
      connectionStringLength,
      connectionStringPrefix: hasConnectionString ? `${connectionStringPrefix}...` : 'not set',
      connectionStringValid,
      connectionStringError,
      hasDatabaseUrl,
      hasPostgresUrl,
      nodeEnv: process.env.NODE_ENV,
      vercel: !!process.env.VERCEL,
      vercelEnv: process.env.VERCEL_ENV,
      runtime: 'nodejs',
    };

    // Test 2: Connection Health Check
    let healthCheck = null;
    try {
      healthCheck = await testConnection();
      diagnostics.healthCheck = healthCheck;
    } catch (error) {
      diagnostics.healthCheck = {
        healthy: false,
        error: error instanceof Error ? error.message : String(error),
        errorCode: (error as any)?.code,
      };
    }

    // Test 3: Connection Initialization Test
    let initializationTest = null;
    try {
      const initStartTime = Date.now();
      await ensureDatabaseConnection();
      const initDuration = Date.now() - initStartTime;
      initializationTest = {
        success: true,
        duration: `${initDuration}ms`,
      };
    } catch (error) {
      initializationTest = {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        errorCode: (error as any)?.code,
        diagnostics: (error as any)?.diagnostics,
        duration: 'failed',
      };
    }
    diagnostics.initialization = initializationTest;

    // Test 4: Simple Query Test
    let queryTest = null;
    try {
      const queryStartTime = Date.now();
      const result = await query<{ count: string }>('SELECT COUNT(*) as count FROM orders');
      const queryDuration = Date.now() - queryStartTime;
      queryTest = {
        success: true,
        result,
        duration: `${queryDuration}ms`,
      };
    } catch (error) {
      queryTest = {
        success: false,
        error: error instanceof Error ? {
          name: error.name,
          message: error.message,
          code: (error as any)?.code,
        } : String(error),
        stack: process.env.NODE_ENV === 'development' && error instanceof Error ? error.stack : undefined,
      };
    }
    diagnostics.queryTest = queryTest;

    // Test 5: Schema Validation (check if key tables exist)
    let schemaTest = null;
    try {
      const tables = await query<{ table_name: string }>(
        `SELECT table_name 
         FROM information_schema.tables 
         WHERE table_schema = 'public' 
         AND table_name IN ('orders', 'order_items', 'stores', 'customers')
         ORDER BY table_name`
      );
      const tableNames = tables.map(t => t.table_name);
      schemaTest = {
        success: true,
        tablesFound: tableNames,
        requiredTables: ['orders', 'order_items', 'stores', 'customers'],
        allRequiredTablesPresent: ['orders', 'order_items', 'stores', 'customers'].every(
          table => tableNames.includes(table)
        ),
      };
    } catch (error) {
      schemaTest = {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
    diagnostics.schemaTest = schemaTest;

    // Overall health assessment
    const overallHealthy = 
      hasConnectionString &&
      connectionStringValid &&
      healthCheck?.healthy === true &&
      initializationTest?.success === true &&
      queryTest?.success === true;

    const totalDuration = Date.now() - startTime;

    // Generate recovery steps if unhealthy
    const recoverySteps: string[] = [];
    if (!hasConnectionString) {
      recoverySteps.push('Set NEON_DATABASE_URL environment variable in Vercel settings or .env.local');
      recoverySteps.push('Verify the environment variable is set for the correct environment (Production/Preview/Development)');
    } else if (!connectionStringValid) {
      recoverySteps.push('Fix connection string format - must start with postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requirestgres://');
    } else if (!healthCheck?.healthy) {
      recoverySteps.push('Check Neon database status in dashboard');
      recoverySteps.push('Verify network connectivity');
      recoverySteps.push('Check for any service alerts from Neon');
    } else if (!initializationTest?.success) {
      recoverySteps.push('Retry connection - may be a temporary network issue');
      recoverySteps.push('Check Neon database logs for connection errors');
    } else if (!queryTest?.success) {
      recoverySteps.push('Verify database schema is properly set up');
      recoverySteps.push('Check database permissions');
    }

    const response = {
      success: overallHealthy,
      healthy: overallHealthy,
      duration: `${totalDuration}ms`,
      diagnostics,
      ...(recoverySteps.length > 0 && { recoverySteps }),
      timestamp: new Date().toISOString(),
    };

    if (!overallHealthy) {
      logger.warn('Database health check failed', undefined, {
        context: 'api.test-db',
        diagnostics,
      });
    }

    return NextResponse.json(response, {
      status: overallHealthy ? 200 : 503,
    });
  } catch (error) {
    const errorDetails = error instanceof Error ? {
      name: error.name,
      message: error.message,
      code: (error as any)?.code,
      stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
      diagnostics: (error as any)?.diagnostics,
    } : { error: String(error) };

    logger.error('Database test endpoint error', error instanceof Error ? error : undefined, {
      context: 'api.test-db',
      errorDetails,
    });

    return NextResponse.json({
      success: false,
      healthy: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      diagnostics,
      details: errorDetails,
      recoverySteps: [
        'Check server logs for detailed error information',
        'Verify NEON_DATABASE_URL is set correctly',
        'Ensure database is accessible from your network',
        'Contact support if the issue persists',
      ],
      timestamp: new Date().toISOString(),
    }, { status: 500 });
  }
}

