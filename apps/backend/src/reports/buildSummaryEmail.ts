/**
 * Email Builder
 * 
 * Builds dark-themed HTML emails for sales reports
 */

import type { PeriodReport } from './summaryQueries.js';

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
  if (value > 0) return '#10b981'; // green
  if (value < 0) return '#ef4444'; // red
  return '#6b7280'; // gray
}

export function buildSummaryEmail(report: PeriodReport): { html: string; text: string } {
  const { period, from, to, metrics, topSkus, topStores, comparison } = report;
  
  const html = `
<!DOCTYPE html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${period} Sales Report</title>
</head>
<body style="background-color: #0f172a; color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 20px; line-height: 1.6;">
  <div style="max-width: 800px; margin: 0 auto;">
    <h1 style="color: #f1f5f9; border-bottom: 2px solid #334155; padding-bottom: 10px;">
      ${period} Sales Report
    </h1>
    <p style="color: #94a3b8; margin-bottom: 30px;">
      ${from} to ${to}
    </p>
    
    <!-- Key Metrics -->
    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; margin-bottom: 40px;">
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #3b82f6;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Revenue</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatCurrency(metrics.revenue)}</div>
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #10b981;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Gross Profit</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatCurrency(metrics.grossProfit)}</div>
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #8b5cf6;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Units Sold</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatNumber(metrics.unitsSold)}</div>
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #f59e0b;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Orders</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatNumber(metrics.orderCount)}</div>
      </div>
    </div>
    
    ${comparison ? `
    <!-- Comparison Section -->
    <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; margin-bottom: 40px;">
      <h2 style="color: #f1f5f9; margin-bottom: 20px; font-size: 20px;">Period Comparison</h2>
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px;">
        <div>
          <div style="color: #94a3b8; font-size: 12px; margin-bottom: 5px;">Revenue Change</div>
          <div style="color: ${getChangeColor(comparison.change.revenuePercent)}; font-size: 18px; font-weight: bold;">
            ${formatPercent(comparison.change.revenuePercent)} (${formatCurrency(comparison.change.revenue)})
          </div>
        </div>
        <div>
          <div style="color: #94a3b8; font-size: 12px; margin-bottom: 5px;">Profit Change</div>
          <div style="color: ${getChangeColor(comparison.change.grossProfitPercent)}; font-size: 18px; font-weight: bold;">
            ${formatPercent(comparison.change.grossProfitPercent)} (${formatCurrency(comparison.change.grossProfit)})
          </div>
        </div>
        <div>
          <div style="color: #94a3b8; font-size: 12px; margin-bottom: 5px;">Units Change</div>
          <div style="color: ${getChangeColor(comparison.change.unitsSoldPercent)}; font-size: 18px; font-weight: bold;">
            ${formatPercent(comparison.change.unitsSoldPercent)} (${formatNumber(comparison.change.unitsSold)})
          </div>
        </div>
        <div>
          <div style="color: #94a3b8; font-size: 12px; margin-bottom: 5px;">Orders Change</div>
          <div style="color: ${getChangeColor(comparison.change.orderCountPercent)}; font-size: 18px; font-weight: bold;">
            ${formatPercent(comparison.change.orderCountPercent)} (${formatNumber(comparison.change.orderCount)})
          </div>
        </div>
      </div>
    </div>
    ` : ''}
    
    <!-- Top SKUs -->
    <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; margin-bottom: 40px;">
      <h2 style="color: #f1f5f9; margin-bottom: 20px; font-size: 20px;">Top SKUs</h2>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 1px solid #334155;">
            <th style="text-align: left; padding: 10px; color: #94a3b8; font-weight: 600;">SKU</th>
            <th style="text-align: left; padding: 10px; color: #94a3b8; font-weight: 600;">Title</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Revenue</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Units</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Profit</th>
          </tr>
        </thead>
        <tbody>
          ${topSkus.map((sku, i) => `
          <tr style="border-bottom: 1px solid #334155;">
            <td style="padding: 10px; color: #f1f5f9;">${sku.normalizedSku}</td>
            <td style="padding: 10px; color: #cbd5e1;">${sku.title || 'N/A'}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(sku.revenue)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatNumber(sku.unitsSold)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(sku.grossProfit)}</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    
    <!-- Top Stores -->
    <div style="background-color: #1e293b; padding: 20px; border-radius: 8px;">
      <h2 style="color: #f1f5f9; margin-bottom: 20px; font-size: 20px;">Top Stores</h2>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 1px solid #334155;">
            <th style="text-align: left; padding: 10px; color: #94a3b8; font-weight: 600;">Store</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Revenue</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Units</th>
          </tr>
        </thead>
        <tbody>
          ${topStores.map(store => `
          <tr style="border-bottom: 1px solid #334155;">
            <td style="padding: 10px; color: #f1f5f9;">${store.storeName}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(store.revenue)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatNumber(store.unitsSold)}</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    
    <p style="color: #64748b; font-size: 12px; margin-top: 40px; text-align: center;">
      Generated by Green Industry Sales Platform
    </p>
  </div>
</body>
</html>
  `.trim();
  
  // Plain text version
  const text = `
${period} Sales Report
${from} to ${to}

Key Metrics:
- Revenue: ${formatCurrency(metrics.revenue)}
- Gross Profit: ${formatCurrency(metrics.grossProfit)}
- Units Sold: ${formatNumber(metrics.unitsSold)}
- Orders: ${formatNumber(metrics.orderCount)}

${comparison ? `
Period Comparison:
- Revenue: ${formatPercent(comparison.change.revenuePercent)} (${formatCurrency(comparison.change.revenue)})
- Profit: ${formatPercent(comparison.change.grossProfitPercent)} (${formatCurrency(comparison.change.grossProfit)})
- Units: ${formatPercent(comparison.change.unitsSoldPercent)} (${formatNumber(comparison.change.unitsSold)})
- Orders: ${formatPercent(comparison.change.orderCountPercent)} (${formatNumber(comparison.change.orderCount)})
` : ''}

Top SKUs:
${topSkus.map((sku, i) => `${i + 1}. ${sku.normalizedSku} - ${sku.title || 'N/A'}: ${formatCurrency(sku.revenue)} (${formatNumber(sku.unitsSold)} units)`).join('\n')}

Top Stores:
${topStores.map(store => `- ${store.storeName}: ${formatCurrency(store.revenue)} (${formatNumber(store.unitsSold)} units)`).join('\n')}
  `.trim();
  
  return { html, text };
}

