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
      headerBg: 'linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)', // Light blue gradient header (matching Revnitic Light branding)
      border: '#cc0000', // Red border for critical
      accent: '#cc0000', // Red accent
      icon: '🔴',
    },
    warning: {
      headerBg: 'linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)', // Light blue gradient header (matching Revnitic Light branding)
      border: '#ff9900', // Orange border for warning
      accent: '#ff9900', // Orange accent
      icon: '⚠️',
    },
    info: {
      headerBg: 'linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)', // Light blue gradient header (matching Revnitic Light branding)
      border: '#0ea5e9', // Light blue border for info (matching Revnitic Light branding)
      accent: '#0ea5e9', // Light blue accent (matching Revnitic Light branding)
      icon: 'ℹ️',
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
      <td style="padding: 0 30px 24px 30px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border: 1px solid #dddddd; background-color: #ffffff;">
          <tr>
            <td style="padding: 20px; background-color: #f8f9fa; border-bottom: 1px solid #dddddd;">
              <h2 style="margin: 0; font-size: 16px; font-weight: 600; color: #2c3e50; font-family: Arial, Helvetica, sans-serif;">Details</h2>
            </td>
          </tr>
          ${alert.details.map((detail, index) => `
          <tr>
            <td style="padding: 16px 20px; ${index < alert.details!.length - 1 ? 'border-bottom: 1px solid #eeeeee;' : ''}">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="30%" style="padding-right: 16px; vertical-align: top;">
                    <div style="font-size: 12px; font-weight: 600; color: #666666; text-transform: uppercase; letter-spacing: 0.5px; font-family: Arial, Helvetica, sans-serif;">${detail.label}</div>
                  </td>
                  <td width="70%" style="vertical-align: top;">
                    <div style="font-size: 14px; color: #2c3e50; word-break: break-word; font-family: Arial, Helvetica, sans-serif;">${detail.value}</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          `).join('')}
        </table>
      </td>
    </tr>
  ` : '';

  const actionButton = alert.actionUrl && alert.actionText ? `
    <tr>
      <td style="padding: 0 30px 24px 30px; text-align: center;">
        <a href="${alert.actionUrl}" style="display: inline-block; text-decoration: none; color: #ffffff; font-size: 14px; font-weight: 600; padding: 12px 24px; background-color: ${colors.accent}; border: 1px solid ${colors.border}; font-family: Arial, Helvetica, sans-serif;">
          ${alert.actionText}
        </a>
      </td>
    </tr>
  ` : '';

  const storeUrlsFooter = alert.stores && alert.stores.length > 0 && alert.stores.some(s => s.url) ? `
    <tr>
      <td style="padding: 0 30px 24px 30px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border: 1px solid #dddddd; background-color: #ffffff;">
          <tr>
            <td style="padding: 20px; background-color: #f8f9fa; border-bottom: 1px solid #dddddd;">
              <h3 style="margin: 0; font-size: 16px; font-weight: 600; color: #2c3e50; font-family: Arial, Helvetica, sans-serif;">Store Sources</h3>
            </td>
          </tr>
          <tr>
            <td style="padding: 16px 20px;">
              ${alert.stores.filter(s => s.url).map((store, index) => {
                const displayName = `${store.name} (${store.platform})`;
                return `
                  <div style="margin-bottom: ${index < alert.stores!.filter(s => s.url).length - 1 ? '12px' : '0'};">
                    <a href="${store.url}" style="color: #0ea5e9; text-decoration: none; font-size: 14px; font-family: Arial, Helvetica, sans-serif;">${displayName}</a>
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
        padding: 20px 15px !important;
      }
      .header-padding {
        padding: 24px 20px !important;
      }
      .header-title {
        font-size: 20px !important;
        line-height: 1.3 !important;
        word-wrap: break-word !important;
        overflow-wrap: break-word !important;
      }
      .header-button-cell {
        display: block !important;
        width: 100% !important;
        text-align: left !important;
        padding-top: 16px !important;
        padding-left: 0 !important;
      }
      .header-title-cell {
        display: block !important;
        width: 100% !important;
      }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #f5f5f5; font-family: Arial, Helvetica, sans-serif;">
  <!-- Wrapper Table -->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f5f5f5; padding: 20px 0;">
    <tr>
      <td align="center">
        <!-- Main Container -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-container" style="max-width: 700px; margin: 0 auto; background-color: #ffffff; border: 1px solid #dddddd;">
          
          <!-- Header -->
          <tr>
            <td class="header-padding" style="background: ${colors.headerBg}; padding: 30px; border-bottom: 3px solid ${colors.border};">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td class="header-title-cell" style="vertical-align: top;">
                    <h1 class="header-title" style="margin: 0 0 8px 0; font-size: 24px; font-weight: 600; color: #ffffff; font-family: Arial, Helvetica, sans-serif; line-height: 1.3; word-wrap: break-word; overflow-wrap: break-word;">
                      ${colors.icon} ${alert.title}
                    </h1>
                    <p style="margin: 0; font-size: 14px; color: #ffffff; font-family: Arial, Helvetica, sans-serif;">
                      System Alert
                    </p>
                  </td>
                  <td class="header-button-cell" align="right" style="vertical-align: middle; padding-left: 20px;">
                    <a href="https://beta.revnitic.com" style="display: inline-block; text-decoration: none; color: #ffffff; font-size: 13px; font-weight: 600; padding: 8px 16px; background-color: rgba(255, 255, 255, 0.2); border: 1px solid rgba(255, 255, 255, 0.3); font-family: Arial, Helvetica, sans-serif; white-space: nowrap;">
                      View App
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Alert Message -->
          <tr>
            <td style="padding: 30px;">
              <p style="margin: 0 0 20px 0; font-size: 16px; color: #2c3e50; line-height: 1.6; font-family: Arial, Helvetica, sans-serif;">
                ${alert.message}
              </p>
            </td>
          </tr>

          ${detailsSection}

          ${actionButton}

          ${storeUrlsFooter}

          <!-- Timestamp -->
          <tr>
            <td style="padding: 20px 30px; border-top: 1px solid #eeeeee;">
              <p style="margin: 0; font-size: 12px; color: #666666; text-align: center; font-family: Arial, Helvetica, sans-serif;">
                Alert generated: ${timestamp} UTC
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 30px; background-color: #f8f9fa; border-top: 1px solid #dddddd;">
              <p style="margin: 0; font-size: 12px; color: #666666; text-align: center; line-height: 1.6; font-family: Arial, Helvetica, sans-serif;">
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

${alert.details && alert.details.length > 0 ? '\nDetails:\n' + alert.details.map(d => `  ${d.label}: ${d.value}`).join('\n') + '\n' : ''}
${alert.actionUrl ? `\nAction: ${alert.actionUrl}\n` : ''}
${alert.stores && alert.stores.length > 0 && alert.stores.some(s => s.url) ? '\nStore Sources:\n' + alert.stores.filter(s => s.url).map(s => `  ${s.name} (${s.platform}): ${s.url}`).join('\n') + '\n' : ''}

Alert generated: ${timestamp} UTC

---
This is an automated alert from Revnitic Alerts.
  `.trim();

  return { html, text };
}
