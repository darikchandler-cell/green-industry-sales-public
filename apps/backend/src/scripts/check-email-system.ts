/**
 * Email System Check Script
 * 
 * Comprehensive check of email functionality:
 * 1. Verifies environment variables are set
 * 2. Tests email sending via AWS SES
 * 3. Checks weekly report logic
 * 4. Verifies email addresses are configured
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

import { loadConfig } from '../config.js';
import { sendEmail } from '../email/sendEmail.js';
import { logger } from '../utils/logger.js';
import { isSunday } from '../utils/dates.js';
import { SESClient, GetIdentityVerificationAttributesCommand } from '@aws-sdk/client-ses';

const log = logger.child({ action: 'checkEmailSystem' });

interface CheckResult {
  name: string;
  status: 'pass' | 'fail' | 'warning';
  message: string;
}

const results: CheckResult[] = [];

function addResult(name: string, status: 'pass' | 'fail' | 'warning', message: string): void {
  results.push({ name, status, message });
  const icon = status === 'pass' ? '✅' : status === 'fail' ? '❌' : '⚠️';
  console.log(`${icon} ${name}: ${message}`);
}

async function checkEnvironmentVariables(): Promise<void> {
  console.log('\n📋 Checking Environment Variables...\n');
  
  const requiredVars = [
    'SUMMARY_EMAIL_TO',
    'ALERT_EMAIL_FROM',
    'ALERT_EMAIL_TO',
  ];
  
  const optionalVars = [
    'AWS_REGION',
    'AWS_ACCESS_KEY_ID',
    'AWS_SECRET_ACCESS_KEY',
  ];
  
  for (const varName of requiredVars) {
    const value = process.env[varName];
    if (value) {
      // Mask sensitive values
      const displayValue = varName.includes('EMAIL_TO') 
        ? value.split(',').length + ' recipient(s)'
        : varName.includes('FROM')
        ? value
        : '***';
      addResult(`Env: ${varName}`, 'pass', `Set (${displayValue})`);
    } else {
      addResult(`Env: ${varName}`, 'fail', 'Not set - REQUIRED');
    }
  }
  
  for (const varName of optionalVars) {
    const value = process.env[varName];
    if (value) {
      addResult(`Env: ${varName}`, 'pass', 'Set');
    } else {
      addResult(`Env: ${varName}`, 'warning', 'Not set (may use IAM role in Lambda)');
    }
  }
}

async function checkAWSConfig(): Promise<void> {
  console.log('\n☁️  Checking AWS Configuration...\n');
  
  const region = process.env.AWS_REGION || 'us-west-2';
  addResult('AWS Region', 'pass', region);
  
  // Check if we can create an SES client
  try {
    const sesClient = new SESClient({ region });
    addResult('AWS SES Client', 'pass', 'Can create SES client');
    
    // Try to get verification attributes (this will fail if credentials are wrong)
    // We'll just check if we can instantiate, actual verification requires permissions
    addResult('AWS Credentials', 'warning', 'Cannot verify without SES permissions (this is OK in Lambda)');
  } catch (error) {
    addResult('AWS SES Client', 'fail', `Failed to create: ${error}`);
  }
}

async function checkEmailAddresses(): Promise<void> {
  console.log('\n📧 Checking Email Address Configuration...\n');
  
  try {
    const config = loadConfig();
    
    if (config.summaryEmailTo && config.summaryEmailTo.length > 0) {
      addResult('Summary Email Recipients', 'pass', `${config.summaryEmailTo.length} recipient(s): ${config.summaryEmailTo.join(', ')}`);
    } else {
      addResult('Summary Email Recipients', 'fail', 'No recipients configured');
    }
    
    if (config.alertEmailTo && config.alertEmailTo.length > 0) {
      addResult('Alert Email Recipients', 'pass', `${config.alertEmailTo.length} recipient(s): ${config.alertEmailTo.join(', ')}`);
    } else {
      addResult('Alert Email Recipients', 'fail', 'No recipients configured');
    }
    
    if (config.alertEmailFrom) {
      addResult('Email From Address', 'pass', config.alertEmailFrom);
    } else {
      addResult('Email From Address', 'fail', 'Not configured');
    }
  } catch (error) {
    addResult('Email Configuration', 'fail', `Failed to load: ${error}`);
  }
}

async function testEmailSending(): Promise<void> {
  console.log('\n📨 Testing Email Sending...\n');
  
  try {
    const config = loadConfig();
    
    if (!config.summaryEmailTo || config.summaryEmailTo.length === 0) {
      addResult('Test Email Send', 'fail', 'No recipients configured - skipping test');
      return;
    }
    
    if (!config.alertEmailFrom) {
      addResult('Test Email Send', 'fail', 'No from address configured - skipping test');
      return;
    }
    
    const testSubject = `[TEST] Email System Check - ${new Date().toISOString()}`;
    const testHtml = `
      <html>
        <body style="font-family: Arial, sans-serif; padding: 20px;">
          <h2>Email System Test</h2>
          <p>This is a test email to verify the email system is working correctly.</p>
          <p><strong>Time:</strong> ${new Date().toISOString()}</p>
          <p><strong>From:</strong> ${config.alertEmailFrom}</p>
          <p><strong>To:</strong> ${config.summaryEmailTo.join(', ')}</p>
          <hr>
          <p style="color: #666; font-size: 12px;">If you received this email, the email system is functioning correctly.</p>
        </body>
      </html>
    `;
    const testText = `Email System Test\n\nThis is a test email to verify the email system is working correctly.\n\nTime: ${new Date().toISOString()}\nFrom: ${config.alertEmailFrom}\nTo: ${config.summaryEmailTo.join(', ')}`;
    
    console.log('  Sending test email...');
    await sendEmail(
      config.summaryEmailTo,
      testSubject,
      testHtml,
      testText,
      config.alertEmailFrom
    );
    
    addResult('Test Email Send', 'pass', `Successfully sent to ${config.summaryEmailTo.length} recipient(s)`);
  } catch (error) {
    addResult('Test Email Send', 'fail', `Failed: ${error instanceof Error ? error.message : String(error)}`);
    log.error('Test email send failed', error as Error);
  }
}

async function checkWeeklyReportLogic(): Promise<void> {
  console.log('\n📅 Checking Weekly Report Logic...\n');
  
  const now = new Date();
  const isTodaySunday = isSunday(now);
  
  addResult('Current Date', 'pass', now.toISOString());
  addResult('Is Today Sunday?', isTodaySunday ? 'pass' : 'warning', 
    isTodaySunday ? 'Yes - weekly report would be sent today' : 'No - weekly report only sent on Sundays');
  
  // Check next Sunday in PST timezone
  // Get current day in PST
  const pstDay = parseInt(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      day: 'numeric'
    }).format(now)
  );
  const pstMonth = parseInt(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      month: 'numeric'
    }).format(now)
  ) - 1;
  const pstYear = parseInt(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric'
    }).format(now)
  );
  const pstDateObj = new Date(pstYear, pstMonth, pstDay);
  const daysUntilSunday = (7 - pstDateObj.getDay()) % 7 || 7;
  const nextSunday = new Date(now);
  nextSunday.setDate(now.getDate() + daysUntilSunday);
  nextSunday.setHours(8, 0, 0, 0); // 8 AM PST
  
  addResult('Next Weekly Report', 'pass', `Scheduled for ${nextSunday.toISOString()} (${daysUntilSunday} day(s) away)`);
  
  // Check EventBridge schedule
  addResult('EventBridge Schedule', 'warning', 'Runs daily at 4 PM UTC (8 AM PST) - check AWS console to verify');
}

async function checkEventBridgeSchedule(): Promise<void> {
  console.log('\n⏰ Checking EventBridge Schedule (if AWS CLI available)...\n');
  
  try {
    const { execSync } = await import('child_process');
    const ruleName = 'green-industry-sales-daily-summary';
    const region = process.env.AWS_REGION || 'us-west-2';
    
    try {
      const output = execSync(
        `aws events describe-rule --name "${ruleName}" --region "${region}" 2>&1`,
        { encoding: 'utf-8', stdio: 'pipe' }
      );
      
      const rule = JSON.parse(output);
      if (rule.State === 'ENABLED') {
        addResult('EventBridge Rule State', 'pass', 'ENABLED');
        addResult('EventBridge Schedule', 'pass', rule.ScheduleExpression || 'Not found');
        addResult('EventBridge Description', 'pass', rule.Description || 'No description');
      } else {
        addResult('EventBridge Rule State', 'fail', `DISABLED - Rule exists but is not enabled`);
      }
    } catch (error: any) {
      if (error.message?.includes('NoSuchEntity') || error.message?.includes('ResourceNotFoundException')) {
        addResult('EventBridge Rule', 'fail', `Rule "${ruleName}" not found - needs to be created`);
      } else if (error.message?.includes('aws: command not found')) {
        addResult('EventBridge Rule', 'warning', 'AWS CLI not available - cannot check (this is OK)');
      } else {
        addResult('EventBridge Rule', 'warning', `Cannot check: ${error.message}`);
      }
    }
  } catch (error) {
    addResult('EventBridge Check', 'warning', 'Cannot check EventBridge (AWS CLI may not be available)');
  }
}

async function main(): Promise<void> {
  console.log('🔍 Email System Check\n');
  console.log('='.repeat(60));
  
  await checkEnvironmentVariables();
  await checkAWSConfig();
  await checkEmailAddresses();
  await checkWeeklyReportLogic();
  await checkEventBridgeSchedule();
  
  // Ask before sending test email
  console.log('\n📨 Test Email Sending...\n');
  console.log('Would you like to send a test email? (This will send an actual email)');
  console.log('Run with --send-test flag to automatically send test email, or');
  console.log('use: npm run send:test to send a full test summary email\n');
  
  if (process.argv.includes('--send-test')) {
    await testEmailSending();
  } else {
    addResult('Test Email Send', 'warning', 'Skipped (use --send-test flag or npm run send:test)');
  }
  
  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('\n📊 Summary\n');
  
  const passed = results.filter(r => r.status === 'pass').length;
  const failed = results.filter(r => r.status === 'fail').length;
  const warnings = results.filter(r => r.status === 'warning').length;
  
  console.log(`✅ Passed: ${passed}`);
  console.log(`❌ Failed: ${failed}`);
  console.log(`⚠️  Warnings: ${warnings}`);
  
  if (failed > 0) {
    console.log('\n❌ Some checks failed - please review the issues above');
    process.exit(1);
  } else if (warnings > 0) {
    console.log('\n⚠️  Some warnings - review if needed');
    process.exit(0);
  } else {
    console.log('\n✅ All checks passed!');
    process.exit(0);
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

