/**
 * Alert Email Builder
 * 
 * Creates beautiful HTML emails for system alerts matching the summary email style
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
  stores?: Array<{
    code: string;
    name: string;
    platform: string;
    url?: string;
  }>;
}

export function buildAlertEmail(alert: AlertData): { html: string; text: string } {
  const severityColors = {
    critical: {
      bg: '#dc2626',
      border: '#ef4444',
      text: '#fca5a5',
      icon: '🚨',
      headerGradient: 'linear-gradient(135deg, #dc2626 0%, #991b1b 100%)',
    },
    warning: {
      bg: '#f59e0b',
      border: '#fbbf24',
      text: '#fcd34d',
      icon: '⚠️',
      headerGradient: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
    },
    info: {
      bg: '#3b82f6',
      border: '#60a5fa',
      text: '#93c5fd',
      icon: 'ℹ️',
      headerGradient: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
    },
  };

  const colors = severityColors[alert.severity];
  const timestamp = alert.timestamp.toLocaleString('en-US', {
    timeZone: 'UTC',
    dateStyle: 'long',
    timeStyle: 'short',
  });

  const detailsSection = alert.details && alert.details.length > 0 ? `
    <tr>
      <td style="padding: 0 40px 32px 40px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 32px;">
          <tr>
            <td>
              <h2 style="margin: 0 0 20px 0; font-size: 18px; font-weight: 700; color: #f1f5f9; letter-spacing: -0.3px;">Details</h2>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                ${alert.details.map(detail => `
                <tr>
                  <td style="padding: 12px 0; border-bottom: 1px solid #334155;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="30%" style="padding-right: 16px; vertical-align: top;">
                          <div style="font-size: 12px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px;">${detail.label}</div>
                        </td>
                        <td width="70%" style="vertical-align: top;">
                          <div style="font-size: 14px; color: #f1f5f9; word-break: break-word;">${detail.value}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                `).join('')}
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  ` : '';

  const actionButton = alert.actionUrl && alert.actionText ? `
    <tr>
      <td style="padding: 0 40px 32px 40px; text-align: center;">
        <a href="${alert.actionUrl}" style="display: inline-block; text-decoration: none; color: #ffffff; font-size: 14px; font-weight: 600; padding: 12px 24px; background-color: #3b82f6; border-radius: 8px; border: 1px solid #2563eb;">
          ${alert.actionText}
        </a>
      </td>
    </tr>
  ` : '';

  const storeUrlsFooter = alert.stores && alert.stores.length > 0 && alert.stores.some(s => s.url) ? `
    <tr>
      <td style="padding: 0 40px 32px 40px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 24px;">
          <tr>
            <td>
              <h3 style="margin: 0 0 16px 0; font-size: 16px; font-weight: 600; color: #f1f5f9;">Store Sources</h3>
              ${alert.stores.filter(s => s.url).map(store => {
                const displayName = `${store.name} (${store.platform})`;
                return `
                  <div style="margin-bottom: 8px;">
                    <a href="${store.url}" style="color: #60a5fa; text-decoration: none; font-size: 14px;">${displayName}</a>
                  </div>
                `;
              }).join('')}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  ` : '';

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${alert.title} - Revnitic Alerts</title>
  <style type="text/css">
    /* Responsive Styles */
    @media only screen and (max-width: 600px) {
      .email-container {
        width: 100% !important;
        max-width: 100% !important;
      }
      .email-padding {
        padding: 24px 20px !important;
      }
      .header-padding {
        padding: 32px 24px !important;
      }
      .header-title {
        font-size: 28px !important;
        line-height: 1.2 !important;
      }
      .header-link {
        display: block !important;
        margin-top: 16px !important;
        text-align: left !important;
        width: 100% !important;
      }
      .header-link-cell {
        width: 100% !important;
        display: block !important;
        text-align: left !important;
        padding-top: 16px !important;
      }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;">
  <!-- Wrapper Table -->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; padding: 40px 0;">
    <tr>
      <td align="center">
        <!-- Main Container -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-container" style="max-width: 680px; margin: 0 auto; background-color: #1e293b; border-radius: 12px; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.3), 0 10px 10px -5px rgba(0, 0, 0, 0.2);">
          
          <!-- Header -->
          <tr>
            <td class="header-padding" style="background: ${colors.headerGradient}; padding: 48px 40px; border-radius: 12px 12px 0 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="70%" style="vertical-align: middle;">
                    <h1 class="header-title" style="margin: 0 0 8px 0; font-size: 36px; font-weight: 700; color: #ffffff; letter-spacing: -0.5px; line-height: 1.1;">
                      ${alert.title}
                    </h1>
                    <p style="margin: 0; font-size: 16px; color: #ffffff; font-weight: 400;">
                      System Alert
                    </p>
                  </td>
                  <td width="30%" class="header-link-cell" style="text-align: right; vertical-align: middle;">
                    <a href="https://beta.revnitic.com" class="header-link" style="display: inline-block; text-decoration: none; color: #ffffff; font-size: 14px; font-weight: 600; padding: 12px 20px; background-color: rgba(255, 255, 255, 0.2); border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.3); transition: background-color 0.2s;">
                      <span style="display: inline-block; vertical-align: middle; margin-right: 8px;">🔗</span>
                      <span style="display: inline-block; vertical-align: middle;">View App</span>
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Alert Banner -->
          <tr>
            <td style="padding: 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #0f172a; border: 2px solid ${colors.border}; border-radius: 12px; padding: 32px;">
                <tr>
                  <td style="text-align: center;">
                    <div style="font-size: 48px; margin-bottom: 16px;">${colors.icon}</div>
                    <h2 style="margin: 0 0 16px 0; font-size: 24px; font-weight: 700; color: #ffffff; letter-spacing: -0.3px;">
                      ${alert.title}
                    </h2>
                    <p style="margin: 0; font-size: 16px; color: ${colors.text}; line-height: 1.6;">
                      ${alert.message}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          ${detailsSection}

          ${actionButton}

          ${storeUrlsFooter}

          <!-- Timestamp -->
          <tr>
            <td style="padding: 0 40px 32px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td style="border-top: 1px solid #334155; padding-top: 24px; text-align: center;">
                    <p style="margin: 0; font-size: 13px; color: #94a3b8;">
                      Alert generated: ${timestamp} UTC
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 32px 40px; background-color: #0f172a; border-radius: 0 0 12px 12px; border-top: 1px solid #334155;">
              <p style="margin: 0; font-size: 12px; color: #94a3b8; text-align: center; line-height: 1.6;">
                If you believe this is an error, please contact the development team.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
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
This is an automated alert from Revnitic Alerts.
  `.trim();

  return { html, text };
}
