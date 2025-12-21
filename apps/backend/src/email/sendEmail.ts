/**
 * Email Service
 * 
 * Sends emails via AWS SES v3.
 * Uses IAM role credentials (no keys in code).
 */

import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { logger } from '../utils/logger.js';

let sesClient: SESClient | null = null;

function getSESClient(region: string = 'us-west-2'): SESClient {
  if (!sesClient) {
    sesClient = new SESClient({ region });
  }
  return sesClient;
}

export async function sendEmail(
  to: string[],
  subject: string,
  html: string,
  text?: string,
  from?: string,
  region?: string,
  senderName?: string
): Promise<void> {
  const log = logger.child({ action: 'sendEmail' });
  
  // Default sender name
  const defaultSenderName = senderName || 'Revnitic Reports';
  
  if (!from) {
    // Try to get from config or env
    const emailAddress = process.env.ALERT_EMAIL_FROM || 'noreply@green-industry-sales.com';
    // Use quotes around display name for proper email header formatting
    from = `"${defaultSenderName}" <${emailAddress}>`;
  } else {
    // Extract email address if from already has a name
    let emailAddress: string;
    if (from.includes('<')) {
      const emailMatch = from.match(/<(.+)>/);
      emailAddress = emailMatch ? emailMatch[1] : from;
    } else {
      emailAddress = from;
    }
    // Always use the provided senderName or default, with quotes around display name
    from = `"${defaultSenderName}" <${emailAddress}>`;
  }
  
  const client = getSESClient(region || process.env.AWS_REGION || 'us-west-2');
  
  // Log the formatted from address for debugging
  log.info('Sending email with from address', { from, senderName: senderName || 'default' });
  
  try {
    const command = new SendEmailCommand({
      Source: from,
      Destination: {
        ToAddresses: to,
      },
      Message: {
        Subject: {
          Data: subject,
          Charset: 'UTF-8',
        },
        Body: {
          Html: {
            Data: html,
            Charset: 'UTF-8',
          },
          ...(text ? {
            Text: {
              Data: text,
              Charset: 'UTF-8',
            },
          } : {}),
        },
      },
    });
    
    await client.send(command);
    log.info('Email sent successfully', { to, subject });
  } catch (error) {
    log.error('Failed to send email', error as Error, { to, subject });
    throw error;
  }
}

