/**
 * CloudWatch Monitoring Integration
 * 
 * Sends metrics and custom events to CloudWatch for monitoring
 */

import { CloudWatchClient, PutMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import { loadConfig } from '../config.js';
import { logger } from '../utils/logger.js';

let cloudwatchClient: CloudWatchClient | null = null;

function getCloudWatchClient(): CloudWatchClient | null {
  if (!cloudwatchClient) {
    const config = loadConfig();
    if (config.awsRegion) {
      cloudwatchClient = new CloudWatchClient({ region: config.awsRegion });
    }
  }
  return cloudwatchClient;
}

/**
 * Send custom metric to CloudWatch
 */
export async function putMetric(
  metricName: string,
  value: number,
  unit: 'Count' | 'Seconds' | 'Percent' = 'Count',
  dimensions?: Record<string, string>
): Promise<void> {
  const client = getCloudWatchClient();
  if (!client) {
    return; // CloudWatch not configured, skip silently
  }

  try {
    const config = loadConfig();
    const dimensionsArray = dimensions
      ? Object.entries(dimensions).map(([Name, Value]) => ({ Name, Value }))
      : [];

    const command = new PutMetricDataCommand({
      Namespace: 'GreenIndustrySales',
      MetricData: [
        {
          MetricName: metricName,
          Value: value,
          Unit: unit,
          Dimensions: dimensionsArray,
          Timestamp: new Date(),
        },
      ],
    });

    await client.send(command);
  } catch (error) {
    // Don't throw - monitoring failures shouldn't break the system
    logger.warn('Failed to send CloudWatch metric', {
      metric: metricName,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
}

/**
 * Track sync metrics
 */
export async function trackSyncMetrics(
  platform: string,
  storeCode: string,
  ordersProcessed: number,
  itemsProcessed: number,
  errors: number,
  durationSeconds: number
): Promise<void> {
  await Promise.all([
    putMetric('Sync.OrdersProcessed', ordersProcessed, 'Count', {
      Platform: platform,
      Store: storeCode,
    }),
    putMetric('Sync.ItemsProcessed', itemsProcessed, 'Count', {
      Platform: platform,
      Store: storeCode,
    }),
    putMetric('Sync.Errors', errors, 'Count', {
      Platform: platform,
      Store: storeCode,
    }),
    putMetric('Sync.Duration', durationSeconds, 'Seconds', {
      Platform: platform,
      Store: storeCode,
    }),
  ]);
}

/**
 * Track API metrics
 */
export async function trackAPIMetrics(
  endpoint: string,
  statusCode: number,
  durationMs: number
): Promise<void> {
  await Promise.all([
    putMetric('API.Requests', 1, 'Count', { Endpoint: endpoint }),
    putMetric('API.StatusCode', statusCode, 'Count', { Endpoint: endpoint }),
    putMetric('API.Duration', durationMs / 1000, 'Seconds', { Endpoint: endpoint }),
  ]);
}

