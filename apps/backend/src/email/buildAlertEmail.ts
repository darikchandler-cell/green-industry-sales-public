/**
 * Alert Email Builder
 * 
 * Creates beautiful Tailwind-style HTML emails for system alerts
 */

export interface AlertData {
  severity: 'critical' | 'warning' | 'info';
  title: string;
  message: string;
  details?: {
    label: string;
    value: string | number;
  }[];
  timestamp: Date;
  actionUrl?: string;
  actionText?: string;
}

export function buildAlertEmail(alert: AlertData): { html: string; text: string } {
  const severityColors = {
    critical: {
      bg: '#7f1d1d',
      border: '#ef4444',
      text: '#fca5a5',
      icon: '🚨',
    },
    warning: {
      bg: '#78350f',
      border: '#f59e0b',
      text: '#fcd34d',
      icon: '⚠️',
    },
    info: {
      bg: '#1e3a8a',
      border: '#3b82f6',
      text: '#93c5fd',
      icon: 'ℹ️',
    },
  };

  const colors = severityColors[alert.severity];
  const timestamp = alert.timestamp.toLocaleString('en-US', {
    timeZone: 'UTC',
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${alert.title}</title>
  <style>
    /* Tailwind-inspired utility classes */
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #1f2937;
      background-color: #f9fafb;
    }
    .container {
      max-width: 600px;
      margin: 0 auto;
      background-color: #ffffff;
    }
    .header {
      background: linear-gradient(135deg, #1e293b 0%, #334155 100%);
      padding: 32px 24px;
      text-align: center;
    }
    .header h1 {
      color: #ffffff;
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .header .subtitle {
      color: #cbd5e1;
      font-size: 14px;
    }
    .alert-banner {
      background-color: ${colors.bg};
      border-left: 4px solid ${colors.border};
      padding: 20px 24px;
      margin: 0;
    }
    .alert-banner .icon {
      font-size: 32px;
      margin-bottom: 12px;
    }
    .alert-banner .title {
      color: #ffffff;
      font-size: 20px;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .alert-banner .message {
      color: ${colors.text};
      font-size: 15px;
      line-height: 1.6;
    }
    .content {
      padding: 24px;
    }
    .details-grid {
      display: grid;
      gap: 16px;
      margin: 24px 0;
    }
    .detail-item {
      background-color: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 8px;
      padding: 16px;
    }
    .detail-label {
      font-size: 12px;
      font-weight: 600;
      color: #6b7280;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 4px;
    }
    .detail-value {
      font-size: 16px;
      color: #1f2937;
      font-weight: 500;
    }
    .action-button {
      display: inline-block;
      background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%);
      color: #ffffff;
      text-decoration: none;
      padding: 12px 24px;
      border-radius: 6px;
      font-weight: 600;
      font-size: 14px;
      margin-top: 16px;
      text-align: center;
    }
    .footer {
      background-color: #f9fafb;
      border-top: 1px solid #e5e7eb;
      padding: 24px;
      text-align: center;
      font-size: 12px;
      color: #6b7280;
    }
    .timestamp {
      color: #9ca3af;
      font-size: 13px;
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid #e5e7eb;
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      <h1>Green Industry Sales</h1>
      <div class="subtitle">System Alert</div>
    </div>

    <!-- Alert Banner -->
    <div class="alert-banner">
      <div class="icon">${colors.icon}</div>
      <div class="title">${alert.title}</div>
      <div class="message">${alert.message}</div>
    </div>

    <!-- Content -->
    <div class="content">
      ${alert.details && alert.details.length > 0 ? `
      <div class="details-grid">
        ${alert.details.map(detail => `
        <div class="detail-item">
          <div class="detail-label">${detail.label}</div>
          <div class="detail-value">${detail.value}</div>
        </div>
        `).join('')}
      </div>
      ` : ''}

      ${alert.actionUrl && alert.actionText ? `
      <div style="text-align: center;">
        <a href="${alert.actionUrl}" class="action-button">${alert.actionText}</a>
      </div>
      ` : ''}

      <div class="timestamp">
        Alert generated: ${timestamp} UTC
      </div>
    </div>

    <!-- Footer -->
    <div class="footer">
      <p>This is an automated alert from the Green Industry Sales Platform.</p>
      <p style="margin-top: 8px;">If you believe this is an error, please contact the development team.</p>
    </div>
  </div>
</body>
</html>
  `.trim();

  const text = `
${colors.icon} ${alert.title}

${alert.message}

${alert.details && alert.details.length > 0 ? alert.details.map(d => `${d.label}: ${d.value}`).join('\n') + '\n' : ''}
${alert.actionUrl ? `\nAction: ${alert.actionUrl}\n` : ''}

Alert generated: ${timestamp} UTC

---
This is an automated alert from the Green Industry Sales Platform.
  `.trim();

  return { html, text };
}

