/**
 * Dashboard API Diagnostic Script
 * Tests all dashboard API endpoints to identify failures
 * Run with: npx tsx apps/web/scripts/test-dashboard-apis.ts
 */

const BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3003';
const TEST_DATE_FROM = '2024-01-01';
const TEST_DATE_TO = '2024-12-31';

interface TestResult {
  endpoint: string;
  status: 'success' | 'error' | 'missing-column' | 'missing-table' | 'missing-function';
  message: string;
  details?: any;
}

async function testEndpoint(
  endpoint: string,
  expectedError?: string
): Promise<TestResult> {
  try {
    const url = `${BASE_URL}${endpoint}`;
    console.log(`Testing: ${url}`);
    
    const response = await fetch(url, {
      headers: {
        'Cookie': process.env.TEST_COOKIE || '', // Add auth cookie if needed
      },
    });

    const text = await response.text();
    let data: any;
    
    try {
      data = JSON.parse(text);
    } catch {
      return {
        endpoint,
        status: 'error',
        message: `Invalid JSON response: ${text.substring(0, 200)}`,
        details: { status: response.status, statusText: response.statusText },
      };
    }

    if (!response.ok) {
      const errorMsg = data.error || data.message || `HTTP ${response.status}`;
      
      // Check for specific database errors
      if (errorMsg.includes('column') && errorMsg.includes('does not exist')) {
        return {
          endpoint,
          status: 'missing-column',
          message: errorMsg,
          details: { status: response.status },
        };
      }
      
      if (errorMsg.includes('relation') && errorMsg.includes('does not exist')) {
        return {
          endpoint,
          status: 'missing-table',
          message: errorMsg,
          details: { status: response.status },
        };
      }
      
      if (errorMsg.includes('function') && errorMsg.includes('does not exist')) {
        return {
          endpoint,
          status: 'missing-function',
          message: errorMsg,
          details: { status: response.status },
        };
      }

      return {
        endpoint,
        status: 'error',
        message: errorMsg,
        details: { status: response.status, data },
      };
    }

    if (!data.success) {
      return {
        endpoint,
        status: 'error',
        message: data.error || 'Request failed',
        details: data,
      };
    }

    return {
      endpoint,
      status: 'success',
      message: 'OK',
      details: { hasData: !!data.data },
    };
  } catch (error) {
    return {
      endpoint,
      status: 'error',
      message: error instanceof Error ? error.message : 'Unknown error',
      details: { error },
    };
  }
}

async function runDiagnostics() {
  console.log('='.repeat(60));
  console.log('Dashboard API Diagnostics');
  console.log('='.repeat(60));
  console.log(`Base URL: ${BASE_URL}`);
  console.log(`Date Range: ${TEST_DATE_FROM} to ${TEST_DATE_TO}`);
  console.log('');

  const endpoints = [
    `/api/metrics/summary?from=${TEST_DATE_FROM}&to=${TEST_DATE_TO}`,
    `/api/metrics/profitability?from=${TEST_DATE_FROM}&to=${TEST_DATE_TO}`,
    `/api/metrics/trends?from=${TEST_DATE_FROM}&to=${TEST_DATE_TO}&granularity=day`,
    `/api/metrics/comparison?from=${TEST_DATE_FROM}&to=${TEST_DATE_TO}&compareFrom=2023-01-01&compareTo=2023-12-31`,
    `/api/metrics/negative-margins?from=${TEST_DATE_FROM}&to=${TEST_DATE_TO}`,
    `/api/metrics/platform-comparison?from=${TEST_DATE_FROM}&to=${TEST_DATE_TO}`,
    `/api/metrics/customer-retention?from=${TEST_DATE_FROM}&to=${TEST_DATE_TO}`,
  ];

  const results: TestResult[] = [];

  for (const endpoint of endpoints) {
    const result = await testEndpoint(endpoint);
    results.push(result);
    
    const icon = result.status === 'success' ? '✓' : '✗';
    const color = result.status === 'success' ? '\x1b[32m' : '\x1b[31m';
    console.log(`${color}${icon}\x1b[0m ${result.endpoint}`);
    console.log(`   ${result.message}`);
    
    if (result.status !== 'success') {
      if (result.details) {
        console.log(`   Details:`, JSON.stringify(result.details, null, 2));
      }
    }
    console.log('');
  }

  // Summary
  console.log('='.repeat(60));
  console.log('Summary');
  console.log('='.repeat(60));
  
  const successCount = results.filter(r => r.status === 'success').length;
  const errorCount = results.filter(r => r.status === 'error').length;
  const missingColumnCount = results.filter(r => r.status === 'missing-column').length;
  const missingTableCount = results.filter(r => r.status === 'missing-table').length;
  const missingFunctionCount = results.filter(r => r.status === 'missing-function').length;

  console.log(`✓ Success: ${successCount}/${results.length}`);
  console.log(`✗ Errors: ${errorCount}`);
  console.log(`📊 Missing Columns: ${missingColumnCount}`);
  console.log(`📋 Missing Tables: ${missingTableCount}`);
  console.log(`⚙️  Missing Functions: ${missingFunctionCount}`);
  console.log('');

  if (missingColumnCount > 0 || missingTableCount > 0 || missingFunctionCount > 0) {
    console.log('\x1b[33m⚠️  Database migration required!\x1b[0m');
    console.log('Run: psql $DATABASE_URL -f apps/backend/src/migrations/setup_dashboard_requirements.sql');
    console.log('');
  }

  if (errorCount > 0) {
    console.log('\x1b[31m✗ Some endpoints are failing. Check the details above.\x1b[0m');
    console.log('');
  }

  // List specific issues
  const missingColumns = results
    .filter(r => r.status === 'missing-column')
    .map(r => r.message.match(/column "(\w+)" does not exist/)?.[1])
    .filter(Boolean);
  
  const missingTables = results
    .filter(r => r.status === 'missing-table')
    .map(r => r.message.match(/relation "(\w+)" does not exist/)?.[1])
    .filter(Boolean);
  
  const missingFunctions = results
    .filter(r => r.status === 'missing-function')
    .map(r => r.message.match(/function "(\w+)" does not exist/)?.[1])
    .filter(Boolean);

  if (missingColumns.length > 0) {
    console.log('Missing Columns:');
    missingColumns.forEach(col => console.log(`  - ${col}`));
    console.log('');
  }

  if (missingTables.length > 0) {
    console.log('Missing Tables:');
    missingTables.forEach(table => console.log(`  - ${table}`));
    console.log('');
  }

  if (missingFunctions.length > 0) {
    console.log('Missing Functions:');
    missingFunctions.forEach(func => console.log(`  - ${func}`));
    console.log('');
  }

  return results;
}

// Run if executed directly
if (require.main === module) {
  runDiagnostics()
    .then(() => {
      console.log('Diagnostics complete.');
      process.exit(0);
    })
    .catch((error) => {
      console.error('Diagnostics failed:', error);
      process.exit(1);
    });
}

export { runDiagnostics, testEndpoint };

