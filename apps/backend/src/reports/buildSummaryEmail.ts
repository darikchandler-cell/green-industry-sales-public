/**
 * Email Builder (Modern Design)
 * 
 * Beautiful, modern email design with custom CSS styling
 */

import type { PeriodReport } from './summaryQueries.js';
import { getCustomOrdersSummary } from '../db/customOrders.js';
import { formatDateLong } from '../utils/dates.js';

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatNumber(num: number): string {
  return new Intl.NumberFormat('en-US').format(num);
}

function formatPercent(value: number): string {
  const sign = value >= 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

function getChangeColor(value: number): string {
  if (value > 0) return '#22c55e'; // green-500
  if (value < 0) return '#ef4444'; // red-500
  return '#64748b'; // gray-500
}

function getChangeIcon(value: number): string {
  if (value > 0) return '↗';
  if (value < 0) return '↘';
  return '→';
}

// Create a progress bar
function createProgressBar(value: number, max: number, color: string, height: number = 6): string {
  const percentage = Math.min((value / max) * 100, 100);
  return `
    <div style="width: 100%; height: ${height}px; background-color: #334155; border-radius: ${height}px; overflow: hidden; position: relative;">
      <div style="width: ${percentage}%; height: 100%; background: ${color}; border-radius: ${height}px; transition: width 0.3s ease;"></div>
    </div>
  `;
}

// Truncate text with ellipses
function truncateText(text: string, maxLength: number): string {
  if (!text || text.length <= maxLength) return text;
  return text.substring(0, maxLength - 3) + '...';
}

export async function buildSummaryEmail(report: PeriodReport): Promise<{ html: string; text: string }> {
  const { period, from, to, metrics, topSkus, topStores, taxReport, comparison } = report;
  
  // Get custom orders summary
  const customOrdersSummary = await getCustomOrdersSummary(
    new Date(from),
    new Date(to)
  );

  // Format dates
  const fromDate = formatDateLong(new Date(from));
  const toDate = formatDateLong(new Date(to));

  // Calculate max values for visualizations
  const maxRevenue = Math.max(...topSkus.map(s => s.revenue), metrics.totalRevenue, 1);
  const maxStoreRevenue = topStores.length > 0 ? Math.max(...topStores.map(s => s.revenue), 1) : 1;
  
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${period} Sales Report</title>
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
      .header-date {
        font-size: 14px !important;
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
      .metric-card {
        width: 100% !important;
        display: block !important;
        padding: 0 0 16px 0 !important;
      }
      .metric-card-last {
        padding: 0 !important;
      }
      .metric-value {
        font-size: 28px !important;
      }
      .metric-label {
        font-size: 12px !important;
      }
      .comparison-card {
        width: 50% !important;
        padding: 0 4px !important;
      }
      .comparison-value {
        font-size: 18px !important;
      }
      .comparison-label {
        font-size: 10px !important;
      }
      .table-section {
        padding: 0 20px 32px 20px !important;
      }
      .table-title {
        font-size: 18px !important;
      }
      .sku-table {
        font-size: 12px !important;
      }
      .store-card {
        width: 100% !important;
        display: block !important;
        padding: 0 0 12px 0 !important;
      }
      .store-card-last {
        padding: 0 !important;
      }
    }
    /* Outlook Fixes */
    <!--[if mso]>
    <style type="text/css">
      table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
      .outlook-group-fix { width:100% !important; }
      td[class="metric-card"] { width: 100% !important; display: block !important; }
      td[class="comparison-card"] { width: 50% !important; }
    </style>
    <![endif]-->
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
            <td class="header-padding" style="background: linear-gradient(135deg, #3b82f6 0%, #8b5cf6 100%); padding: 48px 40px; border-radius: 12px 12px 0 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td width="70%" style="vertical-align: middle;">
                    <h1 class="header-title" style="margin: 0 0 8px 0; font-size: 36px; font-weight: 700; color: #ffffff; letter-spacing: -0.5px; line-height: 1.1;">
                      ${period} Sales Report
                    </h1>
                    <p class="header-date" style="margin: 0; font-size: 16px; color: #ffffff; font-weight: 400;">
                      ${fromDate} → ${toDate}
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

          <!-- Main Metrics Section - 3 Rows, 2 Columns -->
          <tr>
            <td class="email-padding" style="padding: 40px;">
              <!-- Row 1: Total Revenue & Margin -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td class="metric-card" width="50%" style="padding: 0 10px 20px 0; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 180px;">
                      <tr>
                        <td style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 28px; vertical-align: top; height: 100%;">
                          <div class="metric-label" style="font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">Total Revenue</div>
                          <div class="metric-value" style="font-size: 36px; font-weight: 700; color: #f1f5f9; margin-bottom: 8px; line-height: 1.1; word-break: break-word;">${formatCurrency(metrics.totalRevenue)}</div>
                          ${metrics.customOrdersRevenue > 0 ? `
                          <div style="font-size: 12px; color: #64748b; margin-top: 12px; padding-top: 12px; border-top: 1px solid #334155; line-height: 1.5;">
                            <div style="margin-bottom: 4px;"><span style="color: #94a3b8;">Orders:</span> <span style="color: #cbd5e1;">${formatCurrency(metrics.revenue)}</span></div>
                            <div><span style="color: #94a3b8;">Custom:</span> <span style="color: #cbd5e1;">${formatCurrency(metrics.customOrdersRevenue)}</span></div>
                          </div>` : ''}
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td class="metric-card metric-card-last" width="50%" style="padding: 0 0 20px 10px; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 180px;">
                      <tr>
                        <td style="background: #0f172a; border: 1px solid #22c55e; border-radius: 12px; padding: 28px; vertical-align: top; height: 100%;">
                          <div class="metric-label" style="font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">Margin</div>
                          <div class="metric-value" style="font-size: 36px; font-weight: 700; color: #22c55e; margin-bottom: 8px; line-height: 1.1; word-break: break-word;">${formatCurrency(metrics.marginDollars)}</div>
                          <div style="font-size: 14px; color: #94a3b8; margin-bottom: 8px;">${metrics.marginPercent.toFixed(1)}%</div>
                          ${createProgressBar(metrics.marginPercent, 100, '#22c55e', 8)}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                
                <!-- Row 2: Gross Profit & Units Sold -->
                <tr>
                  <td class="metric-card" width="50%" style="padding: 0 10px 20px 0; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 180px;">
                      <tr>
                        <td style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 28px; vertical-align: top; height: 100%;">
                          <div class="metric-label" style="font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">Gross Profit</div>
                          <div class="metric-value" style="font-size: 36px; font-weight: 700; color: #a78bfa; margin-bottom: 8px; line-height: 1.1; word-break: break-word;">${formatCurrency(metrics.grossProfit)}</div>
                          <div style="font-size: 14px; color: #94a3b8;">${metrics.grossProfitPercent.toFixed(1)}%</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td class="metric-card metric-card-last" width="50%" style="padding: 0 0 20px 10px; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 180px;">
                      <tr>
                        <td style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 28px; vertical-align: top; height: 100%;">
                          <div class="metric-label" style="font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">Units Sold</div>
                          <div class="metric-value" style="font-size: 36px; font-weight: 700; color: #f472b6; margin-bottom: 8px; line-height: 1.1; word-break: break-word;">${formatNumber(metrics.unitsSold)}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                
                <!-- Row 3: Total Orders & Total Shipping Costs -->
                <tr>
                  <td class="metric-card" width="50%" style="padding: 0 10px 0 0; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 180px;">
                      <tr>
                        <td style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 28px; vertical-align: top; height: 100%;">
                          <div class="metric-label" style="font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">Total Orders</div>
                          <div class="metric-value" style="font-size: 36px; font-weight: 700; color: #60a5fa; margin-bottom: 8px; line-height: 1.1; word-break: break-word;">${formatNumber(metrics.orderCount + metrics.customOrderCount)}</div>
                          ${metrics.customOrderCount > 0 ? `
                          <div style="font-size: 12px; color: #94a3b8; margin-top: 8px; padding-top: 8px; border-top: 1px solid #334155; line-height: 1.4;">
                            <div style="margin-bottom: 4px; color: #cbd5e1;">${formatNumber(metrics.orderCount)} regular</div>
                            <div style="color: #cbd5e1;">${formatNumber(metrics.customOrderCount)} custom</div>
                          </div>` : ''}
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td class="metric-card metric-card-last" width="50%" style="padding: 0 0 0 10px; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 180px;">
                      <tr>
                        <td style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 28px; vertical-align: top; height: 100%;">
                          <div class="metric-label" style="font-size: 13px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 12px;">Total Shipping Costs</div>
                          <div class="metric-value" style="font-size: 36px; font-weight: 700; color: #fbbf24; margin-bottom: 8px; line-height: 1.1; word-break: break-word;">${formatCurrency(metrics.totalShippingCosts || metrics.shippingCost)}</div>
                          ${metrics.returnCost > 0 ? `
                          <div style="font-size: 12px; color: #64748b; margin-top: 12px; padding-top: 12px; border-top: 1px solid #334155; line-height: 1.5;">
                            <div style="margin-bottom: 4px;"><span style="color: #94a3b8;">Outbound:</span> <span style="color: #cbd5e1;">${formatCurrency(metrics.shippingCost)}</span></div>
                            <div><span style="color: #94a3b8;">Returns:</span> <span style="color: #ef4444;">${formatCurrency(metrics.returnCost)}</span></div>
                          </div>` : ''}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          ${comparison ? `
          <!-- Comparison Section -->
          <tr>
            <td class="email-padding" style="padding: 0 40px 40px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 32px;">
                <tr>
                  <td>
                    <h2 class="table-title" style="margin: 0 0 24px 0; font-size: 20px; font-weight: 700; color: #f1f5f9; letter-spacing: -0.3px;">Period Comparison</h2>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td class="comparison-card" width="25%" style="padding: 0 4px; vertical-align: top;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 110px;">
                            <tr>
                              <td style="text-align: center; padding: 12px 8px; background: #1e293b; border-radius: 8px; border: 1px solid #334155; vertical-align: middle; height: 100%;">
                                <div class="comparison-label" style="font-size: 11px; color: #94a3b8; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Revenue</div>
                                <div class="comparison-value" style="font-size: 22px; font-weight: 700; color: ${getChangeColor(comparison.change.revenuePercent)}; margin-bottom: 4px; line-height: 1.1; white-space: nowrap;">
                                  ${getChangeIcon(comparison.change.revenuePercent)} ${formatPercent(comparison.change.revenuePercent)}
                                </div>
                                <div style="font-size: 11px; color: #cbd5e1; word-break: break-word;">${formatCurrency(comparison.change.revenue)}</div>
                              </td>
                            </tr>
                          </table>
                        </td>
                        <td width="25%" style="padding: 0 4px; vertical-align: top;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 110px;">
                            <tr>
                              <td style="text-align: center; padding: 12px 8px; background: #1e293b; border-radius: 8px; border: 1px solid #334155; vertical-align: middle; height: 100%;">
                                <div style="font-size: 11px; color: #94a3b8; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Margin</div>
                                <div style="font-size: 22px; font-weight: 700; color: ${getChangeColor(comparison.change.marginPercent)}; margin-bottom: 4px; line-height: 1.1; white-space: nowrap;">
                                  ${getChangeIcon(comparison.change.marginPercent)} ${formatPercent(comparison.change.marginPercent)}
                                </div>
                                <div style="font-size: 11px; color: #cbd5e1; word-break: break-word;">${formatCurrency(comparison.change.margin)}</div>
                              </td>
                            </tr>
                          </table>
                        </td>
                        <td width="25%" style="padding: 0 4px; vertical-align: top;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 110px;">
                            <tr>
                              <td style="text-align: center; padding: 12px 8px; background: #1e293b; border-radius: 8px; border: 1px solid #334155; vertical-align: middle; height: 100%;">
                                <div style="font-size: 11px; color: #94a3b8; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Units</div>
                                <div style="font-size: 22px; font-weight: 700; color: ${getChangeColor(comparison.change.unitsSoldPercent)}; margin-bottom: 4px; line-height: 1.1; white-space: nowrap;">
                                  ${getChangeIcon(comparison.change.unitsSoldPercent)} ${formatPercent(comparison.change.unitsSoldPercent)}
                                </div>
                                <div style="font-size: 11px; color: #cbd5e1; word-break: break-word;">${formatNumber(comparison.change.unitsSold)}</div>
                              </td>
                            </tr>
                          </table>
                        </td>
                        <td width="25%" style="padding: 0 4px; vertical-align: top;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="height: 110px;">
                            <tr>
                              <td style="text-align: center; padding: 12px 8px; background: #1e293b; border-radius: 8px; border: 1px solid #334155; vertical-align: middle; height: 100%;">
                                <div style="font-size: 11px; color: #94a3b8; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Orders</div>
                                <div style="font-size: 22px; font-weight: 700; color: ${getChangeColor(comparison.change.orderCountPercent)}; margin-bottom: 4px; line-height: 1.1; white-space: nowrap;">
                                  ${getChangeIcon(comparison.change.orderCountPercent)} ${formatPercent(comparison.change.orderCountPercent)}
                                </div>
                                <div style="font-size: 11px; color: #cbd5e1; word-break: break-word;">${formatNumber(comparison.change.orderCount)}</div>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ` : ''}

          <!-- Top SKUs Section -->
          <tr>
            <td class="table-section" style="padding: 0 40px 40px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 32px;">
                <tr>
                  <td>
                    <h2 class="table-title" style="margin: 0 0 24px 0; font-size: 20px; font-weight: 700; color: #f1f5f9; letter-spacing: -0.3px;">Top SKUs</h2>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                      <thead>
                        <tr>
                          <th style="text-align: left; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">SKU</th>
                          <th style="text-align: left; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">PRODUCT</th>
                          <th style="text-align: right; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">REVENUE</th>
                          <th style="text-align: right; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">UNITS</th>
                          <th style="text-align: right; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">GROSS MARGIN</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${topSkus.map((sku, i) => `
                        <tr>
                          <td colspan="5" style="padding: 0;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                              <tr>
                                <td style="padding: 16px 0; border-bottom: 1px solid #334155;">
                                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                    <tr>
                                      <td width="20%" style="padding-right: 12px; vertical-align: top;">
                                        <div style="font-size: 13px; font-weight: 700; color: #f1f5f9; font-family: 'Monaco', 'Menlo', monospace; word-break: break-word;">${truncateText(sku.normalizedSku, 12)}</div>
                                      </td>
                                      <td width="30%" style="padding-right: 12px; vertical-align: top;">
                                        <div style="font-size: 13px; color: #cbd5e1; line-height: 1.5; word-break: break-word; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;">${sku.title || 'N/A'}</div>
                                      </td>
                                      <td width="16.66%" style="text-align: right; padding-right: 12px; vertical-align: top;">
                                        <div style="font-size: 14px; font-weight: 600; color: #f1f5f9; word-break: break-word;">${formatCurrency(sku.revenue)}</div>
                                      </td>
                                      <td width="16.66%" style="text-align: right; padding-right: 12px; vertical-align: top;">
                                        <div style="font-size: 13px; color: #94a3b8; word-break: break-word;">${formatNumber(sku.unitsSold)}</div>
                                      </td>
                                      <td width="16.66%" style="text-align: right; vertical-align: top;">
                                        <div style="font-size: 14px; font-weight: 600; color: #22c55e; word-break: break-word;">${formatCurrency(sku.grossMarginDollars)}</div>
                                        <div style="font-size: 11px; color: #94a3b8; margin-top: 2px;">${sku.grossMarginPercent.toFixed(1)}%</div>
                                      </td>
                                    </tr>
                                    <tr>
                                      <td colspan="5" style="padding-top: 8px;">
                                        ${createProgressBar(sku.revenue, maxRevenue, '#667eea', 4)}
                                      </td>
                                    </tr>
                                  </table>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Top Stores Section -->
          <tr>
            <td class="table-section" style="padding: 0 40px 40px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 32px;">
                <tr>
                  <td>
                    <h2 class="table-title" style="margin: 0 0 24px 0; font-size: 20px; font-weight: 700; color: #f1f5f9; letter-spacing: -0.3px;">Top Stores</h2>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="sku-table" style="border-collapse: collapse;">
                      <thead>
                        <tr>
                          <th style="text-align: left; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">STORE</th>
                          <th style="text-align: right; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">REVENUE</th>
                          <th style="text-align: right; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">UNITS</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${topStores.map((store, i) => `
                        <tr>
                          <td colspan="3" style="padding: 0;">
                            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                              <tr>
                                <td style="padding: 16px 0; border-bottom: 1px solid #334155;">
                                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                                    <tr>
                                      <td width="50%" style="padding-right: 12px;">
                                        <div style="font-size: 14px; font-weight: 600; color: #f1f5f9; word-break: break-word; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;">${store.storeName}</div>
                                      </td>
                                      <td width="25%" style="text-align: right; padding-right: 12px;">
                                        <div style="font-size: 14px; font-weight: 600; color: #f1f5f9; word-break: break-word;">${formatCurrency(store.revenue)}</div>
                                      </td>
                                      <td width="25%" style="text-align: right;">
                                        <div style="font-size: 13px; color: #94a3b8; word-break: break-word;">${formatNumber(store.unitsSold)}</div>
                                      </td>
                                    </tr>
                                    <tr>
                                      <td colspan="3" style="padding-top: 8px;">
                                        ${createProgressBar(store.revenue, maxStoreRevenue, '#764ba2', 4)}
                                      </td>
                                    </tr>
                                  </table>
                                </td>
                              </tr>
                            </table>
                          </td>
                        </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          ${customOrdersSummary.totalOrders > 0 ? `
          <!-- Custom Orders Section -->
          <tr>
            <td style="padding: 0 40px 40px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #0f172a; border: 1px solid #fbbf24; border-radius: 12px; padding: 32px;">
                <tr>
                  <td>
                    <h2 style="margin: 0 0 20px 0; font-size: 20px; font-weight: 700; color: #f1f5f9; letter-spacing: -0.3px;">Custom Orders (Stripe)</h2>
                    <div style="margin-bottom: 24px;">
                      <div style="font-size: 13px; color: #94a3b8; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Total Custom Orders</div>
                      <div style="font-size: 32px; font-weight: 700; color: #fbbf24; margin-bottom: 4px; line-height: 1.1; word-break: break-word;">${formatNumber(customOrdersSummary.totalOrders)}</div>
                      <div style="font-size: 14px; color: #cbd5e1; word-break: break-word;">Revenue: ${formatCurrency(customOrdersSummary.totalCustomerPaid)}</div>
                    </div>
                    ${customOrdersSummary.byType.length > 0 ? `
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                      <thead>
                        <tr>
                          <th style="text-align: left; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #fbbf24;">TYPE</th>
                          <th style="text-align: right; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #fbbf24;">ORDERS</th>
                          <th style="text-align: right; padding: 12px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #fbbf24;">REVENUE</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${customOrdersSummary.byType.map(type => `
                        <tr style="border-bottom: 1px solid #334155;">
                          <td style="padding: 14px 0; font-size: 13px; color: #f1f5f9; font-weight: 500; word-break: break-word;">${type.type === 'paylink' ? 'Payment Link' : 'Invoice'}</td>
                          <td style="padding: 14px 0; text-align: right; font-size: 13px; color: #94a3b8; word-break: break-word;">${formatNumber(type.count)}</td>
                          <td style="padding: 14px 0; text-align: right; font-size: 13px; font-weight: 600; color: #f1f5f9; word-break: break-word;">${formatCurrency(type.revenue)}</td>
                        </tr>
                        `).join('')}
                      </tbody>
                    </table>
                    ` : ''}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ` : ''}

          ${taxReport ? `
          <!-- Sales Tax Section -->
          <tr>
            <td style="padding: 0 40px 40px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background: #0f172a; border: 1px solid #334155; border-radius: 12px; padding: 32px;">
                <tr>
                  <td>
                    <h2 style="margin: 0 0 24px 0; font-size: 20px; font-weight: 700; color: #f1f5f9; letter-spacing: -0.3px;">Sales Tax Summary</h2>
                    <div style="margin-bottom: 32px; padding: 24px; background: #1e293b; border-radius: 8px; border: 1px solid #334155;">
                      <div style="font-size: 13px; color: #94a3b8; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px; font-weight: 600;">Total Tax Collected</div>
                      <div style="font-size: 32px; font-weight: 700; color: #fbbf24; margin-bottom: 4px; line-height: 1.1; word-break: break-word;">${formatCurrency(taxReport.totalTax)}</div>
                      <div style="font-size: 14px; color: #cbd5e1; word-break: break-word;">Average Rate: ${taxReport.averageTaxRate.toFixed(2)}%</div>
                    </div>
                    
                    <h3 style="margin: 0 0 16px 0; font-size: 16px; font-weight: 600; color: #f1f5f9;">Tax by Country (Top 10)</h3>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; margin-bottom: 32px;">
                      <thead>
                        <tr>
                          <th style="text-align: left; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">COUNTRY</th>
                          <th style="text-align: right; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">ORDERS</th>
                          <th style="text-align: right; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">REVENUE</th>
                          <th style="text-align: right; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">TAX</th>
                          <th style="text-align: right; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">RATE</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${taxReport.byCountry.slice(0, 10).map(loc => `
                        <tr style="border-bottom: 1px solid #334155;">
                          <td style="padding: 12px 0; font-size: 13px; color: #f1f5f9; font-weight: 500; word-break: break-word;">${loc.country || 'Unknown'}</td>
                          <td style="padding: 12px 0; text-align: right; font-size: 13px; color: #94a3b8; word-break: break-word;">${formatNumber(loc.orderCount)}</td>
                          <td style="padding: 12px 0; text-align: right; font-size: 13px; color: #94a3b8; word-break: break-word;">${formatCurrency(loc.revenue)}</td>
                          <td style="padding: 12px 0; text-align: right; font-size: 13px; font-weight: 600; color: #f1f5f9; word-break: break-word;">${formatCurrency(loc.taxCollected)}</td>
                          <td style="padding: 12px 0; text-align: right; font-size: 13px; color: #94a3b8; word-break: break-word;">${loc.taxPercent.toFixed(2)}%</td>
                        </tr>
                        `).join('')}
                      </tbody>
                    </table>
                    
                    <h3 style="margin: 0 0 16px 0; font-size: 16px; font-weight: 600; color: #f1f5f9;">Tax by State (Top 10)</h3>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                      <thead>
                        <tr>
                          <th style="text-align: left; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">COUNTRY</th>
                          <th style="text-align: left; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">STATE</th>
                          <th style="text-align: right; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">ORDERS</th>
                          <th style="text-align: right; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">REVENUE</th>
                          <th style="text-align: right; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">TAX</th>
                          <th style="text-align: right; padding: 10px 0; font-size: 11px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #334155;">RATE</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${taxReport.byState.slice(0, 10).map(loc => `
                        <tr style="border-bottom: 1px solid #334155;">
                          <td style="padding: 12px 0; font-size: 13px; color: #f1f5f9; font-weight: 500; word-break: break-word;">${loc.country || 'Unknown'}</td>
                          <td style="padding: 12px 0; font-size: 13px; color: #f1f5f9; font-weight: 500; word-break: break-word;">${loc.state || 'Unknown'}</td>
                          <td style="padding: 12px 0; text-align: right; font-size: 13px; color: #94a3b8; word-break: break-word;">${formatNumber(loc.orderCount)}</td>
                          <td style="padding: 12px 0; text-align: right; font-size: 13px; color: #94a3b8; word-break: break-word;">${formatCurrency(loc.revenue)}</td>
                          <td style="padding: 12px 0; text-align: right; font-size: 13px; font-weight: 600; color: #f1f5f9; word-break: break-word;">${formatCurrency(loc.taxCollected)}</td>
                          <td style="padding: 12px 0; text-align: right; font-size: 13px; color: #94a3b8; word-break: break-word;">${loc.taxPercent.toFixed(2)}%</td>
                        </tr>
                        `).join('')}
                      </tbody>
                    </table>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          ` : ''}

          <!-- Footer -->
          <tr>
            <td style="padding: 32px 40px; background-color: #0f172a; border-radius: 0 0 12px 12px; border-top: 1px solid #334155;">
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
  
  // Plain text version
  const text = `
${period} Sales Report
${fromDate} to ${toDate}

Key Metrics:
- Revenue: ${formatCurrency(metrics.revenue)}
- Margin (with Shipping): ${formatCurrency(metrics.marginDollars)} (${metrics.marginPercent.toFixed(1)}%)
- Gross Profit: ${formatCurrency(metrics.grossProfit)} (${metrics.grossProfitPercent.toFixed(1)}%)
- Shipping Profit: ${formatCurrency(metrics.shippingProfit)} (Outbound Cost: ${formatCurrency(metrics.shippingCost)}${metrics.returnCost > 0 ? `, Return Cost: ${formatCurrency(metrics.returnCost)}` : ''})${metrics.infrastructureCosts > 0 ? `
- Infrastructure Costs: ${formatCurrency(metrics.infrastructureCosts)} (Servers, Cloud)` : ''}
- Units Sold: ${formatNumber(metrics.unitsSold)}
- Total Orders: ${formatNumber(metrics.orderCount + metrics.customOrderCount)}
- Successful Orders: ${formatNumber(metrics.successfulOrders)} (${formatCurrency(metrics.successfulRevenue)})
- Refunded Orders: ${formatNumber(metrics.refundedOrders)} (${formatCurrency(metrics.refundedRevenue)})
${customOrdersSummary.totalOrders > 0 ? `
- Custom Orders (Stripe): ${formatNumber(customOrdersSummary.totalOrders)} (${formatCurrency(customOrdersSummary.totalCustomerPaid)})` : ''}

${comparison ? `
Period Comparison:
- Revenue: ${formatPercent(comparison.change.revenuePercent)} (${formatCurrency(comparison.change.revenue)})
- Margin: ${formatPercent(comparison.change.marginPercent)} (${formatCurrency(comparison.change.margin)})
- Units: ${formatPercent(comparison.change.unitsSoldPercent)} (${formatNumber(comparison.change.unitsSold)})
- Orders: ${formatPercent(comparison.change.orderCountPercent)} (${formatNumber(comparison.change.orderCount)})
` : ''}

Top SKUs:
${topSkus.map((sku, i) => `${i + 1}. ${sku.normalizedSku} - ${sku.title || 'N/A'}: ${formatCurrency(sku.revenue)} (${formatNumber(sku.unitsSold)} units) - Gross Margin: ${formatCurrency(sku.grossMarginDollars)} (${sku.grossMarginPercent.toFixed(1)}%)`).join('\n')}

${taxReport ? `
Sales Tax Report:
- Total Tax Collected: ${formatCurrency(taxReport.totalTax)}
- Average Tax Rate: ${taxReport.averageTaxRate.toFixed(2)}%

Top Countries by Tax:
${taxReport.byCountry.slice(0, 5).map(loc => `  ${loc.country || 'Unknown'}: ${formatCurrency(loc.taxCollected)} (${loc.taxPercent.toFixed(2)}%) - ${formatNumber(loc.orderCount)} orders`).join('\n')}

Top States by Tax:
${taxReport.byState.slice(0, 5).map(loc => `  ${loc.country || 'Unknown'}, ${loc.state || 'Unknown'}: ${formatCurrency(loc.taxCollected)} (${loc.taxPercent.toFixed(2)}%) - ${formatNumber(loc.orderCount)} orders`).join('\n')}
` : ''}

Top Stores:
${topStores.map(store => `- ${store.storeName}: ${formatCurrency(store.revenue)} (${formatNumber(store.unitsSold)} units)`).join('\n')}
  `.trim();
  
  return { html, text };
}
