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

import { getCustomOrdersSummary } from '../db/customOrders.js';

export async function buildSummaryEmail(report: PeriodReport): Promise<{ html: string; text: string }> {
  const { period, from, to, metrics, topSkus, topStores, taxReport, comparison } = report;
  
  // Get custom orders summary
  const customOrdersSummary = await getCustomOrdersSummary(
    new Date(from),
    new Date(to)
  );
  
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
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Total Revenue</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatCurrency(metrics.totalRevenue)}</div>
        ${metrics.customOrdersRevenue > 0 ? `<div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">Orders: ${formatCurrency(metrics.revenue)} | Custom: ${formatCurrency(metrics.customOrdersRevenue)}</div>` : ''}
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #10b981;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Margin (with Shipping)</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatCurrency(metrics.marginDollars)}</div>
        <div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">${metrics.marginPercent.toFixed(1)}%</div>
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #8b5cf6;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Gross Profit</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatCurrency(metrics.grossProfit)}</div>
        <div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">${metrics.grossProfitPercent.toFixed(1)}%</div>
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #f59e0b;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Shipping Profit</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatCurrency(metrics.shippingProfit)}</div>
        <div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">Cost: ${formatCurrency(metrics.shippingCost)}</div>
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #ec4899;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Units Sold</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatNumber(metrics.unitsSold)}</div>
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #06b6d4;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Total Orders</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatNumber(metrics.orderCount + metrics.customOrderCount)}</div>
        ${metrics.customOrderCount > 0 ? `<div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">Regular: ${formatNumber(metrics.orderCount)} | Custom: ${formatNumber(metrics.customOrderCount)}</div>` : ''}
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #10b981;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Successful Orders</div>
        <div style="color: #10b981; font-size: 24px; font-weight: bold;">${formatNumber(metrics.successfulOrders)}</div>
        <div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">Revenue: ${formatCurrency(metrics.successfulRevenue)}</div>
      </div>
      <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; border-left: 4px solid #f59e0b;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Refunded Orders</div>
        <div style="color: #f59e0b; font-size: 24px; font-weight: bold;">${formatNumber(metrics.refundedOrders)}</div>
        <div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">Revenue: ${formatCurrency(metrics.refundedRevenue)}</div>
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
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Margin</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Margin %</th>
          </tr>
        </thead>
        <tbody>
          ${topSkus.map((sku, i) => `
          <tr style="border-bottom: 1px solid #334155;">
            <td style="padding: 10px; color: #f1f5f9;">${sku.normalizedSku}</td>
            <td style="padding: 10px; color: #cbd5e1;">${sku.title || 'N/A'}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(sku.revenue)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatNumber(sku.unitsSold)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(sku.marginDollars)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${sku.marginPercent.toFixed(1)}%</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    
    <!-- Top Stores -->
    <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; margin-bottom: 40px;">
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
    
    ${customOrdersSummary.totalOrders > 0 ? `
    <!-- Custom Orders Summary -->
    <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; margin-bottom: 40px;">
      <h2 style="color: #f1f5f9; margin-bottom: 20px; font-size: 20px;">Custom Orders (Stripe)</h2>
      <div style="margin-bottom: 20px;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Total Custom Orders</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatNumber(customOrdersSummary.totalOrders)}</div>
        <div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">Revenue: ${formatCurrency(customOrdersSummary.totalCustomerPaid)}</div>
      </div>
      ${customOrdersSummary.byType.length > 0 ? `
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 1px solid #334155;">
            <th style="text-align: left; padding: 10px; color: #94a3b8; font-weight: 600;">Type</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Orders</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Revenue</th>
          </tr>
        </thead>
        <tbody>
          ${customOrdersSummary.byType.map(type => `
          <tr style="border-bottom: 1px solid #334155;">
            <td style="padding: 10px; color: #f1f5f9;">${type.type === 'paylink' ? 'Payment Link' : 'Invoice'}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatNumber(type.count)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(type.revenue)}</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
      ` : ''}
    </div>
    ` : ''}
    
    ${taxReport ? `
    <!-- Sales Tax Report -->
    <div style="background-color: #1e293b; padding: 20px; border-radius: 8px; margin-bottom: 40px;">
      <h2 style="color: #f1f5f9; margin-bottom: 20px; font-size: 20px;">Sales Tax Summary</h2>
      <div style="margin-bottom: 20px;">
        <div style="color: #94a3b8; font-size: 14px; margin-bottom: 8px;">Total Tax Collected</div>
        <div style="color: #f1f5f9; font-size: 24px; font-weight: bold;">${formatCurrency(taxReport.totalTax)}</div>
        <div style="color: #94a3b8; font-size: 12px; margin-top: 4px;">Average Rate: ${taxReport.averageTaxRate.toFixed(2)}%</div>
      </div>
      
      <h3 style="color: #f1f5f9; margin-top: 30px; margin-bottom: 15px; font-size: 16px;">Tax by Country</h3>
      <table style="width: 100%; border-collapse: collapse; margin-bottom: 30px;">
        <thead>
          <tr style="border-bottom: 1px solid #334155;">
            <th style="text-align: left; padding: 10px; color: #94a3b8; font-weight: 600;">Country</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Orders</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Revenue</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Tax</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Rate</th>
          </tr>
        </thead>
        <tbody>
          ${taxReport.byCountry.slice(0, 10).map(loc => `
          <tr style="border-bottom: 1px solid #334155;">
            <td style="padding: 10px; color: #f1f5f9;">${loc.country || 'Unknown'}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatNumber(loc.orderCount)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(loc.revenue)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(loc.taxCollected)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${loc.taxPercent.toFixed(2)}%</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
      
      <h3 style="color: #f1f5f9; margin-top: 30px; margin-bottom: 15px; font-size: 16px;">Tax by State (Top 10)</h3>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="border-bottom: 1px solid #334155;">
            <th style="text-align: left; padding: 10px; color: #94a3b8; font-weight: 600;">Country</th>
            <th style="text-align: left; padding: 10px; color: #94a3b8; font-weight: 600;">State</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Orders</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Revenue</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Tax</th>
            <th style="text-align: right; padding: 10px; color: #94a3b8; font-weight: 600;">Rate</th>
          </tr>
        </thead>
        <tbody>
          ${taxReport.byState.slice(0, 10).map(loc => `
          <tr style="border-bottom: 1px solid #334155;">
            <td style="padding: 10px; color: #f1f5f9;">${loc.country || 'Unknown'}</td>
            <td style="padding: 10px; color: #f1f5f9;">${loc.state || 'Unknown'}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatNumber(loc.orderCount)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(loc.revenue)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${formatCurrency(loc.taxCollected)}</td>
            <td style="padding: 10px; text-align: right; color: #f1f5f9;">${loc.taxPercent.toFixed(2)}%</td>
          </tr>
          `).join('')}
        </tbody>
      </table>
    </div>
    ` : ''}
    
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

