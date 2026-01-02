/**
 * Test Bug Reporter
 * 
 * Simple script to test the bug reporting system.
 * Run with: npm run test:bug-reporter
 * Or: tsx src/scripts/test-bug-reporter.ts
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

import { reportBug, createBugReport } from '../utils/bugReporter.js';
import { logger } from '../utils/logger.js';

async function main() {
  console.log('🧪 Testing Bug Reporter...\n');

  // Test 1: Simple error
  console.log('Test 1: Simple error report');
  try {
    const testError = new Error('This is a test bug report');
    testError.stack = 'Error: This is a test bug report\n    at test-bug-reporter.ts:20:15';
    
    const bug = createBugReport(testError, {
      path: '/test/endpoint',
      method: 'GET',
      testContext: 'This is a test run',
    });

    const result = await reportBug(bug);
    console.log(`✅ Bug report sent! Email: ${result.emailSent}, Issue: ${result.issueNumber || 'N/A'}\n`);
  } catch (error) {
    console.error('❌ Test 1 failed:', error);
  }

  // Test 2: API error with context
  console.log('Test 2: API error with full context');
  try {
    const apiError = new Error('Database connection timeout');
    apiError.name = 'DatabaseError';
    
    const bug = createBugReport(apiError, {
      path: '/api/orders',
      method: 'POST',
      requestBody: { storeCode: 'test-store', dateRange: '2024-01-01' },
      queryParams: { limit: 100 },
      userAgent: 'Mozilla/5.0 Test Browser',
      ip: '127.0.0.1',
    });

    const result = await reportBug(bug);
    console.log(`✅ Bug report sent! Email: ${result.emailSent}, Issue: ${result.issueNumber || 'N/A'}\n`);
  } catch (error) {
    console.error('❌ Test 2 failed:', error);
  }

  // Test 3: Custom bug report
  console.log('Test 3: Custom bug report');
  try {
    const result = await reportBug({
      title: 'Test: Custom Bug Report',
      description: 'This is a custom bug report created for testing purposes. It includes custom severity and category.',
      error: new Error('Custom test error'),
      context: {
        storeCode: 'test-store',
        platform: 'woocommerce',
        customField: 'test-value',
      },
      severity: 'high',
      category: 'sync',
    });

    console.log(`✅ Bug report sent! Email: ${result.emailSent}, Issue: ${result.issueNumber || 'N/A'}\n`);
  } catch (error) {
    console.error('❌ Test 3 failed:', error);
  }

  console.log('✅ All tests completed!');
  console.log('\n📧 Check darikchandler@gmail.com for email reports');
  console.log('🔗 Check GitHub issues for created tickets');
  console.log('\nNote: If GitHub token is not configured, issues will not be created but emails will still be sent.');
}

main().catch((error) => {
  logger.error('Test script failed', error as Error);
  process.exit(1);
});






