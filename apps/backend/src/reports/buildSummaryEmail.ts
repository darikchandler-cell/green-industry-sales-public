/**
 * Email Builder (MJML)
 * 
 * Builds dark-themed MJML emails for sales reports
 */

import { mjmlToHtml } from '../email/mjmlBuilder.js';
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
  if (value > 0) return '#10b981'; // green
  if (value < 0) return '#ef4444'; // red
  return '#6b7280'; // gray
}

export async function buildSummaryEmail(report: PeriodReport): Promise<{ html: string; text: string }> {
  const { period, from, to, metrics, topSkus, topStores, taxReport, comparison } = report;
  
  // Get custom orders summary
  const customOrdersSummary = await getCustomOrdersSummary(
    new Date(from),
    new Date(to)
  );
  
  // Build MJML template
  const mjml = `
    <mjml>
      <mj-head>
        <mj-title>${period} Sales Report</mj-title>
        <mj-preview>${period} Sales Report from ${from} to ${to}</mj-preview>
      </mj-head>
      <mj-body background-color="#0f172a">
        <!-- Header -->
        <mj-section background-color="#1e293b" padding="30px 20px">
          <mj-column>
            <mj-text align="left" font-size="28px" font-weight="bold" color="#f1f5f9" padding-bottom="10px">
              ${period} Sales Report
            </mj-text>
            <mj-text align="left" font-size="16px" color="#94a3b8" padding="0">
              ${from} to ${to}
            </mj-text>
          </mj-column>
        </mj-section>

        <!-- Key Metrics -->
        <mj-section background-color="#0f172a" padding="20px">
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 8px 0">Total Revenue</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#f1f5f9" padding="0 0 4px 0">
              ${formatCurrency(metrics.totalRevenue)}
            </mj-text>
            ${metrics.customOrdersRevenue > 0 ? `
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              Orders: ${formatCurrency(metrics.revenue)} | Custom: ${formatCurrency(metrics.customOrdersRevenue)}
            </mj-text>` : ''}
          </mj-column>
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 8px 0">Margin (with Shipping)</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#f1f5f9" padding="0 0 4px 0">
              ${formatCurrency(metrics.marginDollars)}
            </mj-text>
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              ${metrics.marginPercent.toFixed(1)}%
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 8px 0">Gross Profit</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#f1f5f9" padding="0 0 4px 0">
              ${formatCurrency(metrics.grossProfit)}
            </mj-text>
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              ${metrics.grossProfitPercent.toFixed(1)}%
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 8px 0">Shipping Profit</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#f1f5f9" padding="0 0 4px 0">
              ${formatCurrency(metrics.shippingProfit)}
            </mj-text>
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              Cost: ${formatCurrency(metrics.shippingCost)}
            </mj-text>
          </mj-column>
        </mj-section>

        <mj-section background-color="#0f172a" padding="0 20px 20px 20px">
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 8px 0">Units Sold</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#f1f5f9" padding="0">
              ${formatNumber(metrics.unitsSold)}
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 8px 0">Total Orders</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#f1f5f9" padding="0 0 4px 0">
              ${formatNumber(metrics.orderCount + metrics.customOrderCount)}
            </mj-text>
            ${metrics.customOrderCount > 0 ? `
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              Regular: ${formatNumber(metrics.orderCount)} | Custom: ${formatNumber(metrics.customOrderCount)}
            </mj-text>` : ''}
          </mj-column>
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 8px 0">Successful Orders</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#10b981" padding="0 0 4px 0">
              ${formatNumber(metrics.successfulOrders)}
            </mj-text>
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              Revenue: ${formatCurrency(metrics.successfulRevenue)}
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 8px 0">Refunded Orders</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#f59e0b" padding="0 0 4px 0">
              ${formatNumber(metrics.refundedOrders)}
            </mj-text>
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              Revenue: ${formatCurrency(metrics.refundedRevenue)}
            </mj-text>
          </mj-column>
        </mj-section>

        ${comparison ? `
        <!-- Comparison Section -->
        <mj-section background-color="#1e293b" padding="20px">
          <mj-column>
            <mj-text align="left" font-size="20px" font-weight="bold" color="#f1f5f9" padding-bottom="15px">
              Period Comparison
            </mj-text>
          </mj-column>
        </mj-section>
        <mj-section background-color="#1e293b" padding="0 20px 20px 20px">
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 5px 0">Revenue Change</mj-text>
            <mj-text align="left" font-size="18px" font-weight="bold" color="${getChangeColor(comparison.change.revenuePercent)}" padding="0">
              ${formatPercent(comparison.change.revenuePercent)}
            </mj-text>
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              ${formatCurrency(comparison.change.revenue)}
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 5px 0">Profit Change</mj-text>
            <mj-text align="left" font-size="18px" font-weight="bold" color="${getChangeColor(comparison.change.grossProfitPercent)}" padding="0">
              ${formatPercent(comparison.change.grossProfitPercent)}
            </mj-text>
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              ${formatCurrency(comparison.change.grossProfit)}
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 5px 0">Units Change</mj-text>
            <mj-text align="left" font-size="18px" font-weight="bold" color="${getChangeColor(comparison.change.unitsSoldPercent)}" padding="0">
              ${formatPercent(comparison.change.unitsSoldPercent)}
            </mj-text>
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              ${formatNumber(comparison.change.unitsSold)}
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0 0 5px 0">Orders Change</mj-text>
            <mj-text align="left" font-size="18px" font-weight="bold" color="${getChangeColor(comparison.change.orderCountPercent)}" padding="0">
              ${formatPercent(comparison.change.orderCountPercent)}
            </mj-text>
            <mj-text align="left" font-size="11px" color="#94a3b8" padding="0">
              ${formatNumber(comparison.change.orderCount)}
            </mj-text>
          </mj-column>
        </mj-section>
        ` : ''}

        <!-- Top SKUs -->
        <mj-section background-color="#1e293b" padding="20px">
          <mj-column>
            <mj-text align="left" font-size="20px" font-weight="bold" color="#f1f5f9" padding-bottom="15px">
              Top SKUs
            </mj-text>
          </mj-column>
        </mj-section>
        ${topSkus.map((sku, i) => `
        <mj-section background-color="#1e293b" padding="0 20px ${i === topSkus.length - 1 ? '20px' : '10px'} 20px">
          <mj-column width="20%">
            <mj-text align="left" font-size="14px" font-weight="600" color="#f1f5f9" padding="0">
              ${sku.normalizedSku}
            </mj-text>
          </mj-column>
          <mj-column width="30%">
            <mj-text align="left" font-size="13px" color="#cbd5e1" padding="0">
              ${(sku.title || 'N/A').substring(0, 40)}${(sku.title || '').length > 40 ? '...' : ''}
            </mj-text>
          </mj-column>
          <mj-column width="12.5%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${formatCurrency(sku.revenue)}
            </mj-text>
          </mj-column>
          <mj-column width="12.5%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${formatNumber(sku.unitsSold)}
            </mj-text>
          </mj-column>
          <mj-column width="12.5%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${formatCurrency(sku.marginDollars)}
            </mj-text>
          </mj-column>
          <mj-column width="12.5%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${sku.marginPercent.toFixed(1)}%
            </mj-text>
          </mj-column>
        </mj-section>
        `).join('')}

        <!-- Top Stores -->
        <mj-section background-color="#1e293b" padding="20px">
          <mj-column>
            <mj-text align="left" font-size="20px" font-weight="bold" color="#f1f5f9" padding-bottom="15px">
              Top Stores
            </mj-text>
          </mj-column>
        </mj-section>
        ${topStores.map((store, i) => `
        <mj-section background-color="#1e293b" padding="0 20px ${i === topStores.length - 1 ? '20px' : '10px'} 20px">
          <mj-column width="50%">
            <mj-text align="left" font-size="14px" color="#f1f5f9" padding="0">
              ${store.storeName}
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="right" font-size="14px" color="#f1f5f9" padding="0">
              ${formatCurrency(store.revenue)}
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="right" font-size="14px" color="#f1f5f9" padding="0">
              ${formatNumber(store.unitsSold)}
            </mj-text>
          </mj-column>
        </mj-section>
        `).join('')}

        ${customOrdersSummary.totalOrders > 0 ? `
        <!-- Custom Orders Summary -->
        <mj-section background-color="#1e293b" padding="20px">
          <mj-column>
            <mj-text align="left" font-size="20px" font-weight="bold" color="#f1f5f9" padding-bottom="15px">
              Custom Orders (Stripe)
            </mj-text>
            <mj-text align="left" font-size="14px" color="#94a3b8" padding="0 0 8px 0">Total Custom Orders</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#f1f5f9" padding="0 0 4px 0">
              ${formatNumber(customOrdersSummary.totalOrders)}
            </mj-text>
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0">
              Revenue: ${formatCurrency(customOrdersSummary.totalCustomerPaid)}
            </mj-text>
          </mj-column>
        </mj-section>
        ${customOrdersSummary.byType.length > 0 ? customOrdersSummary.byType.map((type, i) => `
        <mj-section background-color="#1e293b" padding="0 20px ${i === customOrdersSummary.byType.length - 1 ? '20px' : '10px'} 20px">
          <mj-column width="50%">
            <mj-text align="left" font-size="14px" color="#f1f5f9" padding="0">
              ${type.type === 'paylink' ? 'Payment Link' : 'Invoice'}
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="right" font-size="14px" color="#f1f5f9" padding="0">
              ${formatNumber(type.count)}
            </mj-text>
          </mj-column>
          <mj-column width="25%">
            <mj-text align="right" font-size="14px" color="#f1f5f9" padding="0">
              ${formatCurrency(type.revenue)}
            </mj-text>
          </mj-column>
        </mj-section>
        `).join('') : ''}
        ` : ''}

        ${taxReport ? `
        <!-- Sales Tax Report -->
        <mj-section background-color="#1e293b" padding="20px">
          <mj-column>
            <mj-text align="left" font-size="20px" font-weight="bold" color="#f1f5f9" padding-bottom="15px">
              Sales Tax Summary
            </mj-text>
            <mj-text align="left" font-size="14px" color="#94a3b8" padding="0 0 8px 0">Total Tax Collected</mj-text>
            <mj-text align="left" font-size="24px" font-weight="bold" color="#f1f5f9" padding="0 0 4px 0">
              ${formatCurrency(taxReport.totalTax)}
            </mj-text>
            <mj-text align="left" font-size="12px" color="#94a3b8" padding="0">
              Average Rate: ${taxReport.averageTaxRate.toFixed(2)}%
            </mj-text>
          </mj-column>
        </mj-section>
        <mj-section background-color="#1e293b" padding="0 20px 20px 20px">
          <mj-column>
            <mj-text align="left" font-size="16px" font-weight="600" color="#f1f5f9" padding="0 0 10px 0">
              Tax by Country (Top 10)
            </mj-text>
          </mj-column>
        </mj-section>
        ${taxReport.byCountry.slice(0, 10).map((loc, i) => `
        <mj-section background-color="#1e293b" padding="0 20px ${i === 9 ? '20px' : '10px'} 20px">
          <mj-column width="30%">
            <mj-text align="left" font-size="13px" color="#f1f5f9" padding="0">
              ${loc.country || 'Unknown'}
            </mj-text>
          </mj-column>
          <mj-column width="17.5%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${formatNumber(loc.orderCount)}
            </mj-text>
          </mj-column>
          <mj-column width="17.5%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${formatCurrency(loc.revenue)}
            </mj-text>
          </mj-column>
          <mj-column width="17.5%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${formatCurrency(loc.taxCollected)}
            </mj-text>
          </mj-column>
          <mj-column width="17.5%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${loc.taxPercent.toFixed(2)}%
            </mj-text>
          </mj-column>
        </mj-section>
        `).join('')}
        <mj-section background-color="#1e293b" padding="0 20px 20px 20px">
          <mj-column>
            <mj-text align="left" font-size="16px" font-weight="600" color="#f1f5f9" padding="0 0 10px 0">
              Tax by State (Top 10)
            </mj-text>
          </mj-column>
        </mj-section>
        ${taxReport.byState.slice(0, 10).map((loc, i) => `
        <mj-section background-color="#1e293b" padding="0 20px ${i === 9 ? '20px' : '10px'} 20px">
          <mj-column width="25%">
            <mj-text align="left" font-size="13px" color="#f1f5f9" padding="0">
              ${loc.country || 'Unknown'}
            </mj-text>
          </mj-column>
          <mj-column width="15%">
            <mj-text align="left" font-size="13px" color="#f1f5f9" padding="0">
              ${loc.state || 'Unknown'}
            </mj-text>
          </mj-column>
          <mj-column width="15%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${formatNumber(loc.orderCount)}
            </mj-text>
          </mj-column>
          <mj-column width="15%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${formatCurrency(loc.revenue)}
            </mj-text>
          </mj-column>
          <mj-column width="15%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${formatCurrency(loc.taxCollected)}
            </mj-text>
          </mj-column>
          <mj-column width="15%">
            <mj-text align="right" font-size="13px" color="#f1f5f9" padding="0">
              ${loc.taxPercent.toFixed(2)}%
            </mj-text>
          </mj-column>
        </mj-section>
        `).join('')}
        ` : ''}

        <!-- Footer -->
        <mj-section background-color="#0f172a" padding="20px">
          <mj-column>
            <mj-text align="center" font-size="12px" color="#64748b" padding="0">
              Generated by Green Industry Sales Platform
            </mj-text>
          </mj-column>
        </mj-section>
      </mj-body>
    </mjml>
  `.trim();
  
  // Convert MJML to HTML
  const html = mjmlToHtml(mjml);
  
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
