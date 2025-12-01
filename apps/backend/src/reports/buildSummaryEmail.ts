/**
 * Email Builder (Modern Dark Theme)
 * 
 * Builds beautiful dark-themed HTML emails with modern visualizations
 * Uses Tailwind-inspired design system with inline styles for email compatibility
 */

import type { PeriodReport } from './summaryQueries.js';
import { getCustomOrdersSummary } from '../db/customOrders.js';

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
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
  if (value > 0) return '#10b981'; // emerald-500
  if (value < 0) return '#ef4444'; // red-500
  return '#6b7280'; // gray-500
}

function getChangeIcon(value: number): string {
  if (value > 0) return '↑';
  if (value < 0) return '↓';
  return '→';
}

// Create a progress bar visualization using HTML/CSS
function createProgressBar(value: number, max: number, color: string): string {
  const percentage = Math.min((value / max) * 100, 100);
  return `
    <div style="width: 100%; height: 8px; background-color: #1e293b; border-radius: 4px; overflow: hidden; position: relative;">
      <div style="width: ${percentage}%; height: 100%; background: linear-gradient(90deg, ${color}, ${color}dd); border-radius: 4px; transition: width 0.3s ease;"></div>
    </div>
  `;
}

// Create a mini sparkline bar chart
function createMiniChart(values: number[], color: string): string {
  const max = Math.max(...values, 1);
  const bars = values.map(v => (v / max) * 100).join(',');
  const heights = values.map(v => Math.max((v / max) * 100, 5)).join('%,');
  
  return `
    <div style="display: flex; align-items: flex-end; gap: 2px; height: 40px; padding: 4px 0;">
      ${values.map((v, i) => {
        const height = Math.max((v / max) * 100, 5);
        return `<div style="flex: 1; background: linear-gradient(180deg, ${color}, ${color}88); border-radius: 2px 2px 0 0; height: ${height}%; min-height: 4px;"></div>`;
      }).join('')}
    </div>
  `;
}

export async function buildSummaryEmail(report: PeriodReport): Promise<{ html: string; text: string }> {
  const { period, from, to, metrics, topSkus, topStores, taxReport, comparison } = report;
  
  // Get custom orders summary
  const customOrdersSummary = await getCustomOrdersSummary(
    new Date(from),
    new Date(to)
  );

  // Calculate max values for visualizations
  const maxRevenue = Math.max(...topSkus.map(s => s.revenue), metrics.totalRevenue);
  const maxUnits = Math.max(...topSkus.map(s => s.unitsSold), metrics.unitsSold);
  
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${period} Sales Report</title>
  <!--[if mso]>
  <style type="text/css">
    table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
  </style>
  <![endif]-->
</head>
<body style="margin: 0; padding: 0; background-color: #0f172a; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #0f172a;">
    <tr>
      <td align="center" style="padding: 40px 20px;">
        <!-- Main Container -->
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 800px; margin: 0 auto; background-color: #0f172a;">
          
          <!-- Header with Gradient -->
          <tr>
            <td style="background: linear-gradient(135deg, #1e293b 0%, #334155 100%); border-radius: 12px 12px 0 0; padding: 40px 32px; border-bottom: 2px solid #334155;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <td>
                    <h1 style="margin: 0; font-size: 32px; font-weight: 700; color: #f1f5f9; letter-spacing: -0.5px; line-height: 1.2;">
                      ${period} Sales Report
                    </h1>
                    <p style="margin: 12px 0 0 0; font-size: 16px; color: #94a3b8; font-weight: 400;">
                      ${from} → ${to}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Key Metrics Grid -->
          <tr>
            <td style="padding: 32px; background-color: #0f172a;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                <tr>
                  <!-- Revenue Card -->
                  <td width="50%" style="padding: 0 8px 16px 0;">
                    <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-left: 4px solid #3b82f6; border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                      <div style="font-size: 12px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Total Revenue</div>
                      <div style="font-size: 32px; font-weight: 700; color: #f1f5f9; margin-bottom: 4px; line-height: 1.2;">${formatCurrency(metrics.totalRevenue)}</div>
                      ${metrics.customOrdersRevenue > 0 ? `
                      <div style="font-size: 11px; color: #64748b; margin-top: 8px; padding-top: 8px; border-top: 1px solid #334155;">
                        <span style="color: #94a3b8;">Orders:</span> ${formatCurrency(metrics.revenue)} | 
                        <span style="color: #94a3b8;">Custom:</span> ${formatCurrency(metrics.customOrdersRevenue)}
                      </div>` : ''}
                    </div>
                  </td>
                  <!-- Margin Card -->
                  <td width="50%" style="padding: 0 0 16px 8px;">
                    <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-left: 4px solid #10b981; border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                      <div style="font-size: 12px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Margin (with Shipping)</div>
                      <div style="font-size: 32px; font-weight: 700; color: #10b981; margin-bottom: 4px; line-height: 1.2;">${formatCurrency(metrics.marginDollars)}</div>
                      <div style="font-size: 14px; color: #64748b; margin-top: 4px;">${metrics.marginPercent.toFixed(1)}%</div>
                      ${createProgressBar(metrics.marginPercent, 100, '#10b981')}
                    </div>
                  </td>
                </tr>
                <tr>
                  <!-- Gross Profit Card -->
                  <td width="50%" style="padding: 0 8px 16px 0;">
                    <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-left: 4px solid #8b5cf6; border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                      <div style="font-size: 12px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Gross Profit</div>
                      <div style="font-size: 28px; font-weight: 700; color: #a78bfa; margin-bottom: 4px; line-height: 1.2;">${formatCurrency(metrics.grossProfit)}</div>
                      <div style="font-size: 14px; color: #64748b; margin-top: 4px;">${metrics.grossProfitPercent.toFixed(1)}%</div>
                    </div>
                  </td>
                  <!-- Shipping Profit Card -->
                  <td width="50%" style="padding: 0 0 16px 8px;">
                    <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-left: 4px solid #f59e0b; border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                      <div style="font-size: 12px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 8px;">Shipping Profit</div>
                      <div style="font-size: 28px; font-weight: 700; color: #fbbf24; margin-bottom: 4px; line-height: 1.2;">${formatCurrency(metrics.shippingProfit)}</div>
                      <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Cost: ${formatCurrency(metrics.shippingCost)}</div>
                    </div>
                  </td>
                </tr>
                <tr>
                  <!-- Units Sold Card -->
                  <td width="33.33%" style="padding: 0 8px 0 0;">
                    <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-left: 4px solid #ec4899; border-radius: 8px; padding: 20px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                      <div style="font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px;">Units Sold</div>
                      <div style="font-size: 24px; font-weight: 700; color: #f472b6; line-height: 1.2;">${formatNumber(metrics.unitsSold)}</div>
                    </div>
                  </td>
                  <!-- Total Orders Card -->
                  <td width="33.33%" style="padding: 0 8px;">
                    <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-left: 4px solid #06b6d4; border-radius: 8px; padding: 20px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                      <div style="font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px;">Total Orders</div>
                      <div style="font-size: 24px; font-weight: 700; color: #22d3ee; line-height: 1.2;">${formatNumber(metrics.orderCount + metrics.customOrderCount)}</div>
                      ${metrics.customOrderCount > 0 ? `
                      <div style="font-size: 10px; color: #64748b; margin-top: 4px;">
                        Regular: ${formatNumber(metrics.orderCount)} | Custom: ${formatNumber(metrics.customOrderCount)}
                      </div>` : ''}
                    </div>
                  </td>
                  <!-- Successful Orders Card -->
                  <td width="33.33%" style="padding: 0 0 0 8px;">
                    <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-left: 4px solid #10b981; border-radius: 8px; padding: 20px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                      <div style="font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 6px;">Successful</div>
                      <div style="font-size: 24px; font-weight: 700; color: #34d399; line-height: 1.2;">${formatNumber(metrics.successfulOrders)}</div>
                      <div style="font-size: 10px; color: #64748b; margin-top: 4px;">${formatCurrency(metrics.successfulRevenue)}</div>
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          ${comparison ? `
          <!-- Comparison Section -->
          <tr>
            <td style="padding: 0 32px 32px 32px;">
              <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                <h2 style="margin: 0 0 20px 0; font-size: 20px; font-weight: 600; color: #f1f5f9;">Period Comparison</h2>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  <tr>
                    <td width="25%" style="padding: 0 8px 12px 0;">
                      <div style="text-align: center;">
                        <div style="font-size: 11px; color: #94a3b8; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px;">Revenue</div>
                        <div style="font-size: 20px; font-weight: 700; color: ${getChangeColor(comparison.change.revenuePercent)}; margin-bottom: 4px;">
                          ${getChangeIcon(comparison.change.revenuePercent)} ${formatPercent(comparison.change.revenuePercent)}
                        </div>
                        <div style="font-size: 11px; color: #64748b;">${formatCurrency(comparison.change.revenue)}</div>
                      </div>
                    </td>
                    <td width="25%" style="padding: 0 8px 12px 8px;">
                      <div style="text-align: center;">
                        <div style="font-size: 11px; color: #94a3b8; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px;">Profit</div>
                        <div style="font-size: 20px; font-weight: 700; color: ${getChangeColor(comparison.change.grossProfitPercent)}; margin-bottom: 4px;">
                          ${getChangeIcon(comparison.change.grossProfitPercent)} ${formatPercent(comparison.change.grossProfitPercent)}
                        </div>
                        <div style="font-size: 11px; color: #64748b;">${formatCurrency(comparison.change.grossProfit)}</div>
                      </div>
                    </td>
                    <td width="25%" style="padding: 0 8px 12px 8px;">
                      <div style="text-align: center;">
                        <div style="font-size: 11px; color: #94a3b8; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px;">Units</div>
                        <div style="font-size: 20px; font-weight: 700; color: ${getChangeColor(comparison.change.unitsSoldPercent)}; margin-bottom: 4px;">
                          ${getChangeIcon(comparison.change.unitsSoldPercent)} ${formatPercent(comparison.change.unitsSoldPercent)}
                        </div>
                        <div style="font-size: 11px; color: #64748b;">${formatNumber(comparison.change.unitsSold)}</div>
                      </div>
                    </td>
                    <td width="25%" style="padding: 0 0 12px 8px;">
                      <div style="text-align: center;">
                        <div style="font-size: 11px; color: #94a3b8; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px;">Orders</div>
                        <div style="font-size: 20px; font-weight: 700; color: ${getChangeColor(comparison.change.orderCountPercent)}; margin-bottom: 4px;">
                          ${getChangeIcon(comparison.change.orderCountPercent)} ${formatPercent(comparison.change.orderCountPercent)}
                        </div>
                        <div style="font-size: 11px; color: #64748b;">${formatNumber(comparison.change.orderCount)}</div>
                      </div>
                    </td>
                  </tr>
                </table>
              </div>
            </td>
          </tr>
          ` : ''}

          <!-- Top SKUs Section -->
          <tr>
            <td style="padding: 0 32px 32px 32px;">
              <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                <h2 style="margin: 0 0 20px 0; font-size: 20px; font-weight: 600; color: #f1f5f9;">Top SKUs</h2>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                  <thead>
                    <tr>
                      <th style="text-align: left; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">SKU</th>
                      <th style="text-align: left; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Title</th>
                      <th style="text-align: right; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Revenue</th>
                      <th style="text-align: right; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Units</th>
                      <th style="text-align: right; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Margin</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${topSkus.map((sku, i) => `
                    <tr style="border-bottom: 1px solid #334155;">
                      <td style="padding: 16px 12px; font-size: 13px; font-weight: 600; color: #f1f5f9;">${sku.normalizedSku}</td>
                      <td style="padding: 16px 12px; font-size: 13px; color: #cbd5e1;">${(sku.title || 'N/A').substring(0, 35)}${(sku.title || '').length > 35 ? '...' : ''}</td>
                      <td style="padding: 16px 12px; text-align: right; font-size: 13px; font-weight: 600; color: #f1f5f9;">${formatCurrency(sku.revenue)}</td>
                      <td style="padding: 16px 12px; text-align: right; font-size: 13px; color: #cbd5e1;">${formatNumber(sku.unitsSold)}</td>
                      <td style="padding: 16px 12px; text-align: right; font-size: 13px; font-weight: 600; color: #10b981;">${formatCurrency(sku.marginDollars)} <span style="color: #64748b; font-weight: 400;">(${sku.marginPercent.toFixed(1)}%)</span></td>
                    </tr>
                    ${i < topSkus.length - 1 ? `<tr><td colspan="5" style="padding: 0;"><div style="margin: 0 12px;">${createProgressBar(sku.revenue, maxRevenue, '#3b82f6')}</div></td></tr>` : ''}
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </td>
          </tr>

          <!-- Top Stores Section -->
          <tr>
            <td style="padding: 0 32px 32px 32px;">
              <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                <h2 style="margin: 0 0 20px 0; font-size: 20px; font-weight: 600; color: #f1f5f9;">Top Stores</h2>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                  <thead>
                    <tr>
                      <th style="text-align: left; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Store</th>
                      <th style="text-align: right; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Revenue</th>
                      <th style="text-align: right; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Units</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${topStores.map((store, i) => `
                    <tr style="border-bottom: 1px solid #334155;">
                      <td style="padding: 16px 12px; font-size: 14px; font-weight: 500; color: #f1f5f9;">${store.storeName}</td>
                      <td style="padding: 16px 12px; text-align: right; font-size: 14px; font-weight: 600; color: #f1f5f9;">${formatCurrency(store.revenue)}</td>
                      <td style="padding: 16px 12px; text-align: right; font-size: 14px; color: #cbd5e1;">${formatNumber(store.unitsSold)}</td>
                    </tr>
                    ${i < topStores.length - 1 ? `<tr><td colspan="3" style="padding: 0;"><div style="margin: 0 12px;">${createProgressBar(store.revenue, Math.max(...topStores.map(s => s.revenue)), '#8b5cf6')}</div></td></tr>` : ''}
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </td>
          </tr>

          ${customOrdersSummary.totalOrders > 0 ? `
          <!-- Custom Orders Section -->
          <tr>
            <td style="padding: 0 32px 32px 32px;">
              <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                <h2 style="margin: 0 0 20px 0; font-size: 20px; font-weight: 600; color: #f1f5f9;">Custom Orders (Stripe)</h2>
                <div style="margin-bottom: 20px;">
                  <div style="font-size: 12px; color: #94a3b8; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px;">Total Custom Orders</div>
                  <div style="font-size: 28px; font-weight: 700; color: #ec4899; margin-bottom: 4px;">${formatNumber(customOrdersSummary.totalOrders)}</div>
                  <div style="font-size: 13px; color: #64748b;">Revenue: ${formatCurrency(customOrdersSummary.totalCustomerPaid)}</div>
                </div>
                ${customOrdersSummary.byType.length > 0 ? `
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                  <thead>
                    <tr>
                      <th style="text-align: left; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Type</th>
                      <th style="text-align: right; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Orders</th>
                      <th style="text-align: right; padding: 12px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Revenue</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${customOrdersSummary.byType.map(type => `
                    <tr style="border-bottom: 1px solid #334155;">
                      <td style="padding: 16px 12px; font-size: 13px; color: #f1f5f9;">${type.type === 'paylink' ? 'Payment Link' : 'Invoice'}</td>
                      <td style="padding: 16px 12px; text-align: right; font-size: 13px; color: #cbd5e1;">${formatNumber(type.count)}</td>
                      <td style="padding: 16px 12px; text-align: right; font-size: 13px; font-weight: 600; color: #f1f5f9;">${formatCurrency(type.revenue)}</td>
                    </tr>
                    `).join('')}
                  </tbody>
                </table>
                ` : ''}
              </div>
            </td>
          </tr>
          ` : ''}

          ${taxReport ? `
          <!-- Sales Tax Section -->
          <tr>
            <td style="padding: 0 32px 32px 32px;">
              <div style="background: linear-gradient(135deg, #1e293b 0%, #1e293b 100%); border-radius: 8px; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.3);">
                <h2 style="margin: 0 0 20px 0; font-size: 20px; font-weight: 600; color: #f1f5f9;">Sales Tax Summary</h2>
                <div style="margin-bottom: 24px;">
                  <div style="font-size: 12px; color: #94a3b8; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px;">Total Tax Collected</div>
                  <div style="font-size: 28px; font-weight: 700; color: #f59e0b; margin-bottom: 4px;">${formatCurrency(taxReport.totalTax)}</div>
                  <div style="font-size: 13px; color: #64748b;">Average Rate: ${taxReport.averageTaxRate.toFixed(2)}%</div>
                </div>
                
                <h3 style="margin: 24px 0 12px 0; font-size: 16px; font-weight: 600; color: #f1f5f9;">Tax by Country (Top 10)</h3>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse; margin-bottom: 24px;">
                  <thead>
                    <tr>
                      <th style="text-align: left; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Country</th>
                      <th style="text-align: right; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Orders</th>
                      <th style="text-align: right; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Revenue</th>
                      <th style="text-align: right; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Tax</th>
                      <th style="text-align: right; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${taxReport.byCountry.slice(0, 10).map(loc => `
                    <tr style="border-bottom: 1px solid #334155;">
                      <td style="padding: 12px 10px; font-size: 13px; color: #f1f5f9;">${loc.country || 'Unknown'}</td>
                      <td style="padding: 12px 10px; text-align: right; font-size: 13px; color: #cbd5e1;">${formatNumber(loc.orderCount)}</td>
                      <td style="padding: 12px 10px; text-align: right; font-size: 13px; color: #cbd5e1;">${formatCurrency(loc.revenue)}</td>
                      <td style="padding: 12px 10px; text-align: right; font-size: 13px; font-weight: 600; color: #f1f5f9;">${formatCurrency(loc.taxCollected)}</td>
                      <td style="padding: 12px 10px; text-align: right; font-size: 13px; color: #64748b;">${loc.taxPercent.toFixed(2)}%</td>
                    </tr>
                    `).join('')}
                  </tbody>
                </table>
                
                <h3 style="margin: 24px 0 12px 0; font-size: 16px; font-weight: 600; color: #f1f5f9;">Tax by State (Top 10)</h3>
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse: collapse;">
                  <thead>
                    <tr>
                      <th style="text-align: left; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Country</th>
                      <th style="text-align: left; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">State</th>
                      <th style="text-align: right; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Orders</th>
                      <th style="text-align: right; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Revenue</th>
                      <th style="text-align: right; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Tax</th>
                      <th style="text-align: right; padding: 10px; font-size: 11px; font-weight: 600; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid #334155;">Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${taxReport.byState.slice(0, 10).map(loc => `
                    <tr style="border-bottom: 1px solid #334155;">
                      <td style="padding: 12px 10px; font-size: 13px; color: #f1f5f9;">${loc.country || 'Unknown'}</td>
                      <td style="padding: 12px 10px; font-size: 13px; color: #f1f5f9;">${loc.state || 'Unknown'}</td>
                      <td style="padding: 12px 10px; text-align: right; font-size: 13px; color: #cbd5e1;">${formatNumber(loc.orderCount)}</td>
                      <td style="padding: 12px 10px; text-align: right; font-size: 13px; color: #cbd5e1;">${formatCurrency(loc.revenue)}</td>
                      <td style="padding: 12px 10px; text-align: right; font-size: 13px; font-weight: 600; color: #f1f5f9;">${formatCurrency(loc.taxCollected)}</td>
                      <td style="padding: 12px 10px; text-align: right; font-size: 13px; color: #64748b;">${loc.taxPercent.toFixed(2)}%</td>
                    </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            </td>
          </tr>
          ` : ''}

          <!-- Footer -->
          <tr>
            <td style="padding: 32px; text-align: center; background-color: #0f172a; border-radius: 0 0 12px 12px;">
              <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.6;">
                Generated by <span style="color: #94a3b8; font-weight: 500;">Green Industry Sales Platform</span>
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
${from} to ${to}

Key Metrics:
- Revenue: ${formatCurrency(metrics.revenue)}
- Margin (with Shipping): ${formatCurrency(metrics.marginDollars)} (${metrics.marginPercent.toFixed(1)}%)
- Gross Profit: ${formatCurrency(metrics.grossProfit)} (${metrics.grossProfitPercent.toFixed(1)}%)
- Shipping Profit: ${formatCurrency(metrics.shippingProfit)} (Cost: ${formatCurrency(metrics.shippingCost)})
- Units Sold: ${formatNumber(metrics.unitsSold)}
- Total Orders: ${formatNumber(metrics.orderCount + metrics.customOrderCount)}
- Successful Orders: ${formatNumber(metrics.successfulOrders)} (${formatCurrency(metrics.successfulRevenue)})
- Refunded Orders: ${formatNumber(metrics.refundedOrders)} (${formatCurrency(metrics.refundedRevenue)})
${customOrdersSummary.totalOrders > 0 ? `
- Custom Orders (Stripe): ${formatNumber(customOrdersSummary.totalOrders)} (${formatCurrency(customOrdersSummary.totalCustomerPaid)})` : ''}

${comparison ? `
Period Comparison:
- Revenue: ${formatPercent(comparison.change.revenuePercent)} (${formatCurrency(comparison.change.revenue)})
- Profit: ${formatPercent(comparison.change.grossProfitPercent)} (${formatCurrency(comparison.change.grossProfit)})
- Units: ${formatPercent(comparison.change.unitsSoldPercent)} (${formatNumber(comparison.change.unitsSold)})
- Orders: ${formatPercent(comparison.change.orderCountPercent)} (${formatNumber(comparison.change.orderCount)})
` : ''}

Top SKUs:
${topSkus.map((sku, i) => `${i + 1}. ${sku.normalizedSku} - ${sku.title || 'N/A'}: ${formatCurrency(sku.revenue)} (${formatNumber(sku.unitsSold)} units) - Margin: ${formatCurrency(sku.marginDollars)} (${sku.marginPercent.toFixed(1)}%)`).join('\n')}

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
