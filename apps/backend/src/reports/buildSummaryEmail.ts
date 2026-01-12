/**
 * Email Builder (Professional Design)
 * 
 * Clean, professional email design suitable for business reports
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
  if (value > 0) return '#0ea5e9'; // Sky blue positive
  if (value < 0) return '#b91c1c'; // Deep red negative
  return '#4b5563'; // Neutral gray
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
        padding: 20px 15px !important;
      }
      .header-padding {
        padding: 24px 20px !important;
      }
      .header-title {
        font-size: 22px !important;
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
      .metric-card {
        width: 100% !important;
        display: block !important;
        padding: 0 0 12px 0 !important;
      }
      .metric-card-last {
        padding: 0 !important;
      }
    }
    /* Outlook Fixes */
    <!--[if mso]>
    <style type="text/css">
      table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
      .outlook-group-fix { width:100% !important; }
      td[class="metric-card"] { width: 100% !important; display: block !important; }
    </style>
    <![endif]-->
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
            <td class="header-padding" style="background: linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%); padding: 30px 40px; border-bottom: 3px solid #0ea5e9;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td class="header-title-cell" style="vertical-align: top;">
                    <h1 class="header-title" style="margin: 0 0 8px 0; font-size: 28px; font-weight: 600; color: #ffffff; line-height: 1.3; word-wrap: break-word; overflow-wrap: break-word; font-family: Arial, Helvetica, sans-serif;">
                      ${period} Sales Report
                    </h1>
                    <p style="margin: 0; font-size: 14px; color: #e0e0e0; font-weight: 400; font-family: Arial, Helvetica, sans-serif;">
                      ${fromDate} - ${toDate}
                    </p>
                  </td>
                  <td class="header-button-cell" align="right" style="vertical-align: middle; padding-left: 20px;">
                    <a href="https://beta.revnitic.com" style="display: inline-block; text-decoration: none; color: #ffffff; font-size: 13px; font-weight: 500; padding: 8px 16px; background-color: rgba(255, 255, 255, 0.2); border: 1px solid rgba(255, 255, 255, 0.3); font-family: Arial, Helvetica, sans-serif; white-space: nowrap;">
                      View Dashboard
                    </a>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Main Metrics Section -->
          <tr>
            <td class="email-padding" style="padding: 30px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <!-- Row 1: Revenue & Margin -->
                <tr>
                  <td class="metric-card" width="50%" style="padding: 0 10px 20px 0; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="background-color: #ffffff; border: 1px solid #dddddd; padding: 20px;">
                          <div style="font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Total Revenue</div>
                          <div style="font-size: 32px; font-weight: 700; color: #2c3e50; margin-bottom: 4px; line-height: 1.1;">${formatCurrency(metrics.totalRevenue)}</div>
                          ${metrics.customOrdersRevenue > 0 ? `
                          <div style="font-size: 11px; color: #888888; margin-top: 8px; padding-top: 8px; border-top: 1px solid #eeeeee;">
                            <div style="margin-bottom: 2px;">Orders: ${formatCurrency(metrics.revenue)}</div>
                            <div>Custom: ${formatCurrency(metrics.customOrdersRevenue)}</div>
                          </div>` : ''}
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td class="metric-card metric-card-last" width="50%" style="padding: 0 0 20px 10px; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="background-color: #ffffff; border: 1px solid #dddddd; padding: 20px;">
                          <div style="font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Margin</div>
                          <div style="font-size: 32px; font-weight: 700; color: #2c3e50; margin-bottom: 4px; line-height: 1.1;">${formatCurrency(metrics.marginDollars)}</div>
                          <div style="font-size: 13px; color: #666666;">${metrics.marginPercent.toFixed(1)}%</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                
                <!-- Row 2: Gross Profit & Units Sold -->
                <tr>
                  <td class="metric-card" width="50%" style="padding: 0 10px 20px 0; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="background-color: #ffffff; border: 1px solid #dddddd; padding: 20px;">
                          <div style="font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Gross Profit</div>
                          <div style="font-size: 32px; font-weight: 700; color: #2c3e50; margin-bottom: 4px; line-height: 1.1;">${formatCurrency(metrics.grossProfit)}</div>
                          <div style="font-size: 13px; color: #666666;">${metrics.grossProfitPercent.toFixed(1)}%</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td class="metric-card metric-card-last" width="50%" style="padding: 0 0 20px 10px; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="background-color: #ffffff; border: 1px solid #dddddd; padding: 20px;">
                          <div style="font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Units Sold</div>
                          <div style="font-size: 32px; font-weight: 700; color: #2c3e50; margin-bottom: 4px; line-height: 1.1;">${formatNumber(metrics.unitsSold)}</div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                
                <!-- Row 3: Orders & Shipping Costs -->
                <tr>
                  <td class="metric-card" width="50%" style="padding: 0 10px 0 0; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="background-color: #ffffff; border: 1px solid #dddddd; padding: 20px;">
                          <div style="font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Total Orders</div>
                          <div style="font-size: 32px; font-weight: 700; color: #2c3e50; margin-bottom: 4px; line-height: 1.1;">${formatNumber(metrics.orderCount + metrics.customOrderCount)}</div>
                          ${metrics.customOrderCount > 0 ? `
                          <div style="font-size: 11px; color: #888888; margin-top: 8px; padding-top: 8px; border-top: 1px solid #eeeeee;">
                            <div style="margin-bottom: 2px;">${formatNumber(metrics.orderCount)} regular</div>
                            <div>${formatNumber(metrics.customOrderCount)} custom</div>
                          </div>` : ''}
                        </td>
                      </tr>
                    </table>
                  </td>
                  <td class="metric-card metric-card-last" width="50%" style="padding: 0 0 0 10px; vertical-align: top;">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="background-color: #ffffff; border: 1px solid #dddddd; padding: 20px;">
                          <div style="font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Shipping Costs</div>
                          <div style="font-size: 32px; font-weight: 700; color: #2c3e50; margin-bottom: 4px; line-height: 1.1;">${formatCurrency(metrics.totalShippingCosts || metrics.shippingCost)}</div>
                          ${metrics.returnCost > 0 ? `
                          <div style="font-size: 11px; color: #888888; margin-top: 8px; padding-top: 8px; border-top: 1px solid #eeeeee;">
                            <div style="margin-bottom: 2px;">Outbound: ${formatCurrency(metrics.shippingCost)}</div>
                            <div>Returns: ${formatCurrency(metrics.returnCost)}</div>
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
            <td style="padding: 0 40px 30px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f9f9f9; border: 1px solid #dddddd; padding: 24px;">
                <tr>
                  <td>
                    <h2 style="margin: 0 0 20px 0; font-size: 18px; font-weight: 600; color: #2c3e50;">Period Comparison</h2>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td width="25%" style="padding: 0 6px; vertical-align: top;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                              <td style="text-align: center; padding: 16px 8px; background-color: #ffffff; border: 1px solid #dddddd;">
                                <div style="font-size: 10px; color: #666666; margin-bottom: 6px; text-transform: uppercase; font-weight: 600;">Revenue</div>
                                <div style="font-size: 20px; font-weight: 700; color: ${getChangeColor(comparison.change.revenuePercent)}; margin-bottom: 4px; line-height: 1.1;">
                                  ${formatPercent(comparison.change.revenuePercent)}
                                </div>
                                <div style="font-size: 11px; color: #666666;">${formatCurrency(comparison.change.revenue)}</div>
                              </td>
                            </tr>
                          </table>
                        </td>
                        <td width="25%" style="padding: 0 6px; vertical-align: top;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                              <td style="text-align: center; padding: 16px 8px; background-color: #ffffff; border: 1px solid #dddddd;">
                                <div style="font-size: 10px; color: #666666; margin-bottom: 6px; text-transform: uppercase; font-weight: 600;">Margin</div>
                                <div style="font-size: 20px; font-weight: 700; color: ${getChangeColor(comparison.change.marginPercent)}; margin-bottom: 4px; line-height: 1.1;">
                                  ${formatPercent(comparison.change.marginPercent)}
                                </div>
                                <div style="font-size: 11px; color: #666666;">${formatCurrency(comparison.change.margin)}</div>
                              </td>
                            </tr>
                          </table>
                        </td>
                        <td width="25%" style="padding: 0 6px; vertical-align: top;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                              <td style="text-align: center; padding: 16px 8px; background-color: #ffffff; border: 1px solid #dddddd;">
                                <div style="font-size: 10px; color: #666666; margin-bottom: 6px; text-transform: uppercase; font-weight: 600;">Units</div>
                                <div style="font-size: 20px; font-weight: 700; color: ${getChangeColor(comparison.change.unitsSoldPercent)}; margin-bottom: 4px; line-height: 1.1;">
                                  ${formatPercent(comparison.change.unitsSoldPercent)}
                                </div>
                                <div style="font-size: 11px; color: #666666;">${formatNumber(comparison.change.unitsSold)}</div>
                              </td>
                            </tr>
                          </table>
                        </td>
                        <td width="25%" style="padding: 0 6px; vertical-align: top;">
                          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                            <tr>
                              <td style="text-align: center; padding: 16px 8px; background-color: #ffffff; border: 1px solid #dddddd;">
                                <div style="font-size: 10px; color: #666666; margin-bottom: 6px; text-transform: uppercase; font-weight: 600;">Orders</div>
                                <div style="font-size: 20px; font-weight: 700; color: ${getChangeColor(comparison.change.orderCountPercent)}; margin-bottom: 4px; line-height: 1.1;">
                                  ${formatPercent(comparison.change.orderCountPercent)}
                                </div>
                                <div style="font-size: 11px; color: #666666;">${formatNumber(comparison.change.orderCount)}</div>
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
            <td style="padding: 0 40px 30px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border: 1px solid #dddddd;">
                <tr>
                  <td style="padding: 24px;">
                    <h2 style="margin: 0 0 20px 0; font-size: 18px; font-weight: 600; color: #2c3e50;">Top SKUs</h2>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                      <thead>
                        <tr style="background-color: #f9f9f9;">
                          <th style="text-align: left; padding: 10px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 2px solid #dddddd;">SKU</th>
                          <th style="text-align: left; padding: 10px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 2px solid #dddddd;">Product</th>
                          <th style="text-align: right; padding: 10px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 2px solid #dddddd;">Revenue</th>
                          <th style="text-align: right; padding: 10px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 2px solid #dddddd;">Units</th>
                          <th style="text-align: right; padding: 10px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 2px solid #dddddd;">Margin</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${topSkus.map((sku, i) => `
                        <tr style="border-bottom: 1px solid #eeeeee;">
                          <td style="padding: 12px; font-size: 13px; font-weight: 600; color: #2c3e50; font-family: 'Courier New', monospace;">${truncateText(sku.normalizedSku, 15)}</td>
                          <td style="padding: 12px; font-size: 13px; color: #666666;">${sku.title || 'N/A'}</td>
                          <td style="padding: 12px; text-align: right; font-size: 13px; font-weight: 600; color: #2c3e50;">${formatCurrency(sku.revenue)}</td>
                          <td style="padding: 12px; text-align: right; font-size: 13px; color: #666666;">${formatNumber(sku.unitsSold)}</td>
                          <td style="padding: 12px; text-align: right; font-size: 13px; font-weight: 600; color: #2c3e50;">
                            ${formatCurrency(sku.grossMarginDollars)}
                            <div style="font-size: 11px; color: #888888; margin-top: 2px;">${sku.grossMarginPercent.toFixed(1)}%</div>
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
            <td style="padding: 0 40px 30px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border: 1px solid #dddddd;">
                <tr>
                  <td style="padding: 24px;">
                    <h2 style="margin: 0 0 20px 0; font-size: 18px; font-weight: 600; color: #2c3e50;">Top Stores</h2>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                      <thead>
                        <tr style="background-color: #f9f9f9;">
                          <th style="text-align: left; padding: 10px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 2px solid #dddddd;">Store</th>
                          <th style="text-align: right; padding: 10px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 2px solid #dddddd;">Revenue</th>
                          <th style="text-align: right; padding: 10px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 2px solid #dddddd;">Units</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${topStores.map((store, i) => `
                        <tr style="border-bottom: 1px solid #eeeeee;">
                          <td style="padding: 12px; font-size: 13px; font-weight: 500; color: #2c3e50;">${store.storeName}</td>
                          <td style="padding: 12px; text-align: right; font-size: 13px; font-weight: 600; color: #2c3e50;">${formatCurrency(store.revenue)}</td>
                          <td style="padding: 12px; text-align: right; font-size: 13px; color: #666666;">${formatNumber(store.unitsSold)}</td>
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
            <td style="padding: 0 40px 30px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #fff9e6; border: 1px solid #dddddd;">
                <tr>
                  <td style="padding: 24px;">
                    <h2 style="margin: 0 0 16px 0; font-size: 18px; font-weight: 600; color: #2c3e50;">Custom Orders (Stripe)</h2>
                    <div style="margin-bottom: 20px;">
                      <div style="font-size: 11px; color: #666666; margin-bottom: 6px; text-transform: uppercase; font-weight: 600;">Total Custom Orders</div>
                      <div style="font-size: 28px; font-weight: 700; color: #2c3e50; margin-bottom: 4px; line-height: 1.1;">${formatNumber(customOrdersSummary.totalOrders)}</div>
                      <div style="font-size: 13px; color: #666666;">Revenue: ${formatCurrency(customOrdersSummary.totalCustomerPaid)}</div>
                    </div>
                    ${customOrdersSummary.byType.length > 0 ? `
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                      <thead>
                        <tr style="background-color: #ffffff;">
                          <th style="text-align: left; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Type</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Orders</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Revenue</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${customOrdersSummary.byType.map(type => `
                        <tr style="border-bottom: 1px solid #eeeeee;">
                          <td style="padding: 10px 12px; font-size: 13px; color: #2c3e50; font-weight: 500;">${type.type === 'paylink' ? 'Payment Link' : 'Invoice'}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; color: #666666;">${formatNumber(type.count)}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; font-weight: 600; color: #2c3e50;">${formatCurrency(type.revenue)}</td>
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
            <td style="padding: 0 40px 30px 40px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #ffffff; border: 1px solid #dddddd;">
                <tr>
                  <td style="padding: 24px;">
                    <h2 style="margin: 0 0 20px 0; font-size: 18px; font-weight: 600; color: #2c3e50;">Sales Tax Summary</h2>
                    <div style="margin-bottom: 24px; padding: 16px; background-color: #f9f9f9; border: 1px solid #dddddd;">
                      <div style="font-size: 11px; color: #666666; margin-bottom: 6px; text-transform: uppercase; font-weight: 600;">Total Tax Collected</div>
                      <div style="font-size: 28px; font-weight: 700; color: #2c3e50; margin-bottom: 4px; line-height: 1.1;">${formatCurrency(taxReport.totalTax)}</div>
                      <div style="font-size: 13px; color: #666666;">Average Rate: ${taxReport.averageTaxRate.toFixed(2)}%</div>
                    </div>
                    
                    <h3 style="margin: 0 0 12px 0; font-size: 15px; font-weight: 600; color: #2c3e50;">Tax by Country (Top 10)</h3>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; margin-bottom: 24px;">
                      <thead>
                        <tr style="background-color: #f9f9f9;">
                          <th style="text-align: left; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Country</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Orders</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Revenue</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Tax</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${taxReport.byCountry.slice(0, 10).map(loc => `
                        <tr style="border-bottom: 1px solid #eeeeee;">
                          <td style="padding: 10px 12px; font-size: 13px; color: #2c3e50; font-weight: 500;">${loc.country || 'Unknown'}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; color: #666666;">${formatNumber(loc.orderCount)}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; color: #666666;">${formatCurrency(loc.revenue)}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; font-weight: 600; color: #2c3e50;">${formatCurrency(loc.taxCollected)}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; color: #666666;">${loc.taxPercent.toFixed(2)}%</td>
                        </tr>
                        `).join('')}
                      </tbody>
                    </table>
                    
                    <h3 style="margin: 0 0 12px 0; font-size: 15px; font-weight: 600; color: #2c3e50;">Tax by State (Top 10)</h3>
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                      <thead>
                        <tr style="background-color: #f9f9f9;">
                          <th style="text-align: left; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Country</th>
                          <th style="text-align: left; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">State</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Orders</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Revenue</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Tax</th>
                          <th style="text-align: right; padding: 8px 12px; font-size: 11px; font-weight: 600; color: #666666; text-transform: uppercase; border-bottom: 1px solid #dddddd;">Rate</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${taxReport.byState.slice(0, 10).map(loc => `
                        <tr style="border-bottom: 1px solid #eeeeee;">
                          <td style="padding: 10px 12px; font-size: 13px; color: #2c3e50; font-weight: 500;">${loc.country || 'Unknown'}</td>
                          <td style="padding: 10px 12px; font-size: 13px; color: #2c3e50; font-weight: 500;">${loc.state || 'Unknown'}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; color: #666666;">${formatNumber(loc.orderCount)}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; color: #666666;">${formatCurrency(loc.revenue)}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; font-weight: 600; color: #2c3e50;">${formatCurrency(loc.taxCollected)}</td>
                          <td style="padding: 10px 12px; text-align: right; font-size: 13px; color: #666666;">${loc.taxPercent.toFixed(2)}%</td>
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
            <td style="padding: 20px 40px; background-color: #f9f9f9; border-top: 1px solid #dddddd; text-align: center;">
              <p style="margin: 0; font-size: 12px; color: #888888;">
                <a href="https://beta.revnitic.com" style="color: #0ea5e9; text-decoration: none;">View Full Dashboard</a>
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
