/**
 * Alert Email Builder (MJML)
 * 
 * Creates beautiful MJML-based HTML emails for system alerts
 */

import { mjmlToHtml, buildStoreUrlsFooter, type StoreInfo } from './mjmlBuilder.js';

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
  stores?: StoreInfo[];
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

  const detailsSection = alert.details && alert.details.length > 0 ? `
    <mj-section background-color="#1e293b" padding="20px">
      <mj-column>
        ${alert.details.map(detail => `
          <mj-text padding="10px 0" font-size="14px">
            <span style="color: #94a3b8; font-weight: 600; text-transform: uppercase; font-size: 12px; letter-spacing: 0.5px;">${detail.label}:</span>
            <span style="color: #f1f5f9; font-weight: 500; margin-left: 8px;">${detail.value}</span>
          </mj-text>
        `).join('')}
      </mj-column>
    </mj-section>
  ` : '';

  const actionButton = alert.actionUrl && alert.actionText ? `
    <mj-section background-color="#1e293b" padding="20px">
      <mj-column>
        <mj-button background-color="#3b82f6" color="#ffffff" href="${alert.actionUrl}" font-size="14px" font-weight="600" border-radius="6px" padding="12px 24px">
          ${alert.actionText}
        </mj-button>
      </mj-column>
    </mj-section>
  ` : '';

  const storeUrlsFooter = buildStoreUrlsFooter(alert.stores || []);

  const mjml = `
    <mjml>
      <mj-head>
        <mj-title>${alert.title} - Green Industry Sales</mj-title>
      </mj-head>
      <mj-body background-color="#0f172a">
        <!-- Header -->
        <mj-section background-color="#1e293b" padding="32px 24px">
          <mj-column>
            <mj-text align="center" font-size="24px" font-weight="600" color="#ffffff" padding-bottom="8px">
              Green Industry Sales
            </mj-text>
            <mj-text align="center" font-size="14px" color="#cbd5e1">
              System Alert
            </mj-text>
          </mj-column>
        </mj-section>

        <!-- Alert Banner -->
        <mj-section background-color="${colors.bg}" padding="20px 24px">
          <mj-column>
            <mj-text align="center" font-size="32px" padding-bottom="12px">
              ${colors.icon}
            </mj-text>
            <mj-text align="center" font-size="20px" font-weight="600" color="#ffffff" padding-bottom="8px">
              ${alert.title}
            </mj-text>
            <mj-text align="center" font-size="15px" color="${colors.text}" line-height="1.6">
              ${alert.message}
            </mj-text>
          </mj-column>
        </mj-section>

        ${detailsSection}

        ${actionButton}

        <!-- Timestamp -->
        <mj-section background-color="#1e293b" padding="20px">
          <mj-column>
            <mj-divider border-color="#334155" border-width="1px" padding="16px 0" />
            <mj-text align="center" font-size="13px" color="#9ca3af">
              Alert generated: ${timestamp} UTC
            </mj-text>
          </mj-column>
        </mj-section>

        ${storeUrlsFooter}

        <!-- Footer -->
        <mj-section background-color="#0f172a" padding="24px">
          <mj-column>
            <mj-text align="center" font-size="12px" color="#64748b" line-height="1.6">
              <p>This is an automated alert from the Green Industry Sales Platform.</p>
              <p style="margin-top: 8px;">If you believe this is an error, please contact the development team.</p>
            </mj-text>
          </mj-column>
        </mj-section>
      </mj-body>
    </mjml>
  `.trim();

  const html = mjmlToHtml(mjml);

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
