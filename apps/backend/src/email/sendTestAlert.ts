/**
 * Test Alert Email Script
 * 
 * Sends test alert emails (critical, warning, info) to verify the email template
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
import { initDatabase } from '../db.js';
import { sendEmail } from './sendEmail.js';
import { buildAlertEmail } from './buildAlertEmail.js';
import { logger } from '../utils/logger.js';
import type { AlertData } from './buildAlertEmail.js';

async function sendTestAlert(severity: 'critical' | 'warning' | 'info'): Promise<void> {
  const log = logger.child({ action: 'sendTestAlert', severity });
  
  try {
    log.info('Starting test alert email generation');
    
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    const testAlert: AlertData = {
      severity,
      title: severity === 'critical' 
        ? 'Test Critical Alert - System Down'
        : severity === 'warning'
        ? 'Test Warning Alert - High Error Rate'
        : 'Test Info Alert - System Maintenance',
      message: severity === 'critical'
        ? 'This is a test critical alert. The system is experiencing a critical issue that requires immediate attention.'
        : severity === 'warning'
        ? 'This is a test warning alert. The system is experiencing degraded performance.'
        : 'This is a test info alert. Scheduled maintenance will occur tonight.',
      details: [
        { label: 'Severity', value: severity.toUpperCase() },
        { label: 'Status', value: severity === 'critical' ? 'CRITICAL' : severity === 'warning' ? 'WARNING' : 'INFO' },
        { label: 'Test Mode', value: 'Yes' },
        { label: 'Timestamp', value: new Date().toISOString() },
      ],
      timestamp: new Date(),
      actionUrl: 'https://beta.revnitic.com',
      actionText: 'View Dashboard',
    };
    
    const { html, text } = buildAlertEmail(testAlert);
    
    // Send to the configured alert email addresses
    await sendEmail(
      config.alertEmailTo,
      `[TEST ${severity.toUpperCase()}] ${testAlert.title} - Revnitic Alerts`,
      html,
      text,
      config.alertEmailFrom,
      undefined,
      'Revnitic Alerts'
    );
    
    log.info('Test alert email sent successfully', { 
      to: config.alertEmailTo,
      from: config.alertEmailFrom,
      severity 
    });
    
    console.log(`✅ Test ${severity} alert email sent successfully!`);
    console.log(`   To: ${config.alertEmailTo.join(', ')}`);
    console.log(`   From: Revnitic Alerts <${config.alertEmailFrom}>`);
    
  } catch (error) {
    log.error('Failed to send test alert email', error as Error);
    console.error(`❌ Failed to send test ${severity} alert email:`, error);
    process.exit(1);
  }
}

// Run if executed directly
const severity = process.argv[2] as 'critical' | 'warning' | 'info' || 'critical';

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('sendTestAlert.ts')) {
  sendTestAlert(severity)
    .then(() => {
      process.exit(0);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

export { sendTestAlert };


