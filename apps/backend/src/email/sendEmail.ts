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
  
  // Extract email address from 'from' parameter
  let emailAddress: string;
  if (!from) {
    // Try to get from config or env
    emailAddress = process.env.ALERT_EMAIL_FROM || 'noreply@green-industry-sales.com';
  } else if (from.includes('<')) {
    // Extract email from "Display Name <email@domain.com>" format
    const emailMatch = from.match(/<(.+)>/);
    emailAddress = emailMatch ? emailMatch[1] : from;
  } else {
    emailAddress = from;
  }
  
  // IMPORTANT: When using domain verification in AWS SES, the Source field
  // should contain ONLY the email address (no display name). The display name
  // will appear in the email client automatically via the From header.
  // Using a display name in Source can cause SES to require individual email verification
  // even if the domain is verified.
  // 
  // AWS SES behavior:
  // - Domain verified: Can send from any address, but Source must be email only
  // - Email verified: Can use display name in Source field
  const sourceEmail = emailAddress;
  
  const client = getSESClient(region || process.env.AWS_REGION || 'us-west-2');
  
  // Log the formatted addresses for debugging
  log.info('Sending email', { 
    source: sourceEmail, 
    senderName: senderName || 'default',
    to 
  });
  
  try {
    const command = new SendEmailCommand({
      Source: sourceEmail, // Use only email address for domain-verified domains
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
    log.error('Failed to send email', error as Error, { to, subject, source: sourceEmail });
    throw error;
  }
}

