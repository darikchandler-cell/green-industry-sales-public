/**
 * Monitoring & Alerting System
 * 
 * Sends beautiful Tailwind-style alert emails for system issues
 */

import { sendEmail } from '../email/sendEmail.js';
import { buildAlertEmail } from '../email/buildAlertEmail.js';
import { loadConfig } from '../config.js';
import { logger } from '../utils/logger.js';
import type { AlertData } from '../email/buildAlertEmail.js';

const ALERT_EMAIL = 'alerts@hollowventures.com';

/**
 * Send a system alert
 */
export async function sendAlert(alert: Omit<AlertData, 'timestamp'>): Promise<void> {
  const log = logger.child({ operation: 'send_alert', severity: alert.severity });
  
  try {
    const config = loadConfig();
    const alertData: AlertData = {
      ...alert,
      timestamp: new Date(),
    };

    const { html, text } = buildAlertEmail(alertData);

    await sendEmail(
      [ALERT_EMAIL],
      `[${alert.severity.toUpperCase()}] ${alert.title} - Revnitic Alerts`,
      html,
      text,
      config.alertEmailFrom,
      undefined,
      'Revnitic Alerts'
    );

    log.info('Alert sent successfully', { title: alert.title, severity: alert.severity });
  } catch (error) {
    log.error('Failed to send alert', error as Error);
    // Don't throw - alerting failures shouldn't break the system
  }
}

/**
 * Send critical alert (system down, data loss, etc.)
 */
export async function sendCriticalAlert(
  title: string,
  message: string,
  details?: Array<{ label: string; value: string | number }>,
  actionUrl?: string
): Promise<void> {
  await sendAlert({
    severity: 'critical',
    title,
    message,
    details,
    actionUrl,
    actionText: 'View Details',
  });
}

/**
 * Send warning alert (degraded performance, sync issues, etc.)
 */
export async function sendWarningAlert(
  title: string,
  message: string,
  details?: Array<{ label: string; value: string | number }>,
  actionUrl?: string
): Promise<void> {
  await sendAlert({
    severity: 'warning',
    title,
    message,
    details,
    actionUrl,
    actionText: 'View Details',
  });
}

/**
 * Send info alert (maintenance, updates, etc.)
 */
export async function sendInfoAlert(
  title: string,
  message: string,
  details?: Array<{ label: string; value: string | number }>,
  actionUrl?: string
): Promise<void> {
  await sendAlert({
    severity: 'info',
    title,
    message,
    details,
    actionUrl,
    actionText: 'View Details',
  });
}

/**
 * Alert for sync failures
 */
export async function sendSyncFailureAlert(
  storeName: string,
  platform: string,
  errorCount: number,
  totalOrders: number,
  errors: string[]
): Promise<void> {
  await sendWarningAlert(
    `Order Sync Failed: ${storeName}`,
    `Failed to sync orders from ${storeName} (${platform}). ${errorCount} errors occurred.`,
    [
      { label: 'Store', value: storeName },
      { label: 'Platform', value: platform },
      { label: 'Errors', value: errorCount },
      { label: 'Orders Processed', value: totalOrders },
      { label: 'Sample Error', value: errors[0]?.substring(0, 100) || 'N/A' },
    ]
  );
}

/**
 * Alert for database connection failures
 */
export async function sendDatabaseFailureAlert(error: Error): Promise<void> {
  await sendCriticalAlert(
    'Database Connection Failed',
    'Unable to connect to the database. All operations are blocked.',
    [
      { label: 'Error', value: error.message },
      { label: 'Time', value: new Date().toISOString() },
    ]
  );
}

/**
 * Alert for high error rate
 */
export async function sendHighErrorRateAlert(
  errorRate: number,
  threshold: number,
  timeWindow: string
): Promise<void> {
  await sendWarningAlert(
    'High Error Rate Detected',
    `Error rate (${errorRate.toFixed(1)}%) exceeds threshold (${threshold}%) over the last ${timeWindow}.`,
    [
      { label: 'Current Error Rate', value: `${errorRate.toFixed(1)}%` },
      { label: 'Threshold', value: `${threshold}%` },
      { label: 'Time Window', value: timeWindow },
    ]
  );
}

/**
 * Alert for cost threshold exceeded
 */
export async function sendCostAlert(
  currentCost: number,
  budget: number,
  period: string
): Promise<void> {
  const percentUsed = (currentCost / budget) * 100;
  
  await sendWarningAlert(
    'AWS Cost Budget Alert',
    `Current AWS costs ($${currentCost.toFixed(2)}) have reached ${percentUsed.toFixed(0)}% of the monthly budget ($${budget}).`,
    [
      { label: 'Current Cost', value: `$${currentCost.toFixed(2)}` },
      { label: 'Budget', value: `$${budget}` },
      { label: 'Percent Used', value: `${percentUsed.toFixed(1)}%` },
      { label: 'Period', value: period },
    ],
    'https://console.aws.amazon.com/cost-management/home'
  );
}

