/**
 * Test Email Script
 * 
 * Sends a test email with sample data to verify the email template
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { loadConfig } from '../config.js';
import { initDatabase } from '../db.js';
import { sendEmail } from '../email/sendEmail.js';
import { buildSummaryEmail } from './buildSummaryEmail.js';
import { logger } from '../utils/logger.js';
import type { PeriodReport } from './summaryQueries.js';

async function sendTestEmail(): Promise<void> {
  const log = logger.child({ action: 'sendTestEmail' });
  
  try {
    log.info('Starting test email generation');
    
    const config = loadConfig();
    initDatabase(config.databaseUrl);
    
    // Create a sample report for testing
    const now = new Date();
    const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000); // 7 days ago
    const to = now;
    
    const testReport: PeriodReport = {
      period: 'Test',
      from: from.toISOString(),
      to: to.toISOString(),
      metrics: {
        totalRevenue: 125000,
        revenue: 100000,
        customOrdersRevenue: 25000,
        marginDollars: 45000,
        marginPercent: 36.0,
        grossProfit: 55000,
        grossProfitPercent: 44.0,
        shippingProfit: 10000,
        shippingRevenue: 15000,
        shippingCost: 5000,
        returnCost: 1000,
        totalShippingCosts: 6000,
        platformFees: 2500,
        paymentProcessingFees: 1500,
        monthlyOperationalCosts: 500,
        adSpend: 5000,
        infrastructureCosts: 112,
        netProfit: 34388,
        netProfitPercent: 27.5,
        roi: 650,
        roas: 24.5,
        unitsSold: 1250,
        orderCount: 450,
        customOrderCount: 25,
        successfulOrders: 420,
        successfulRevenue: 95000,
        refundedOrders: 30,
        refundedRevenue: 5000,
      },
      topSkus: [
        {
          normalizedSku: 'SKU-001',
          title: 'Premium Product A',
          revenue: 25000,
          unitsSold: 250,
          grossProfit: 12000,
          grossMarginDollars: 10000,
          grossMarginPercent: 40.0,
        },
        {
          normalizedSku: 'SKU-002',
          title: 'Standard Product B',
          revenue: 20000,
          unitsSold: 400,
          grossProfit: 8000,
          grossMarginDollars: 7000,
          grossMarginPercent: 35.0,
        },
        {
          normalizedSku: 'SKU-003',
          title: 'Economy Product C',
          revenue: 15000,
          unitsSold: 500,
          grossProfit: 6000,
          grossMarginDollars: 5000,
          grossMarginPercent: 33.3,
        },
      ],
      topStores: [
        {
          storeCode: 'STORE-A',
          storeName: 'Store A',
          revenue: 50000,
          unitsSold: 500,
        },
        {
          storeCode: 'STORE-B',
          storeName: 'Store B',
          revenue: 40000,
          unitsSold: 400,
        },
        {
          storeCode: 'STORE-C',
          storeName: 'Store C',
          revenue: 35000,
          unitsSold: 350,
        },
      ],
      taxReport: {
        totalTax: 8500,
        totalRevenue: 125000,
        averageTaxRate: 6.8,
        byCountry: [
          {
            country: 'United States',
            state: null,
            orderCount: 300,
            revenue: 75000,
            taxCollected: 5100,
            taxPercent: 6.8,
          },
          {
            country: 'Canada',
            state: null,
            orderCount: 100,
            revenue: 30000,
            taxCollected: 2400,
            taxPercent: 8.0,
          },
        ],
        byState: [
          {
            country: 'United States',
            state: 'California',
            orderCount: 150,
            revenue: 40000,
            taxCollected: 3200,
            taxPercent: 8.0,
          },
          {
            country: 'United States',
            state: 'Texas',
            orderCount: 100,
            revenue: 25000,
            taxCollected: 1500,
            taxPercent: 6.0,
          },
        ],
      },
      comparison: {
        current: {
          totalRevenue: 125000,
          revenue: 100000,
          customOrdersRevenue: 25000,
          marginDollars: 45000,
          marginPercent: 36.0,
          grossProfit: 55000,
          grossProfitPercent: 44.0,
          shippingProfit: 10000,
          shippingRevenue: 15000,
          shippingCost: 5000,
          returnCost: 1000,
          totalShippingCosts: 6000,
          platformFees: 2500,
          paymentProcessingFees: 1500,
          monthlyOperationalCosts: 500,
          adSpend: 5000,
          infrastructureCosts: 112,
          netProfit: 34388,
          netProfitPercent: 27.5,
          roi: 650,
          roas: 24.5,
          unitsSold: 1250,
          orderCount: 450,
          customOrderCount: 25,
          successfulOrders: 420,
          successfulRevenue: 95000,
          refundedOrders: 30,
          refundedRevenue: 5000,
        },
        prior: {
          totalRevenue: 115000,
          revenue: 90000,
          customOrdersRevenue: 25000,
          marginDollars: 40000,
          marginPercent: 34.8,
          grossProfit: 50000,
          grossProfitPercent: 43.5,
          shippingProfit: 9000,
          shippingRevenue: 14000,
          shippingCost: 5000,
          returnCost: 800,
          totalShippingCosts: 5800,
          platformFees: 2300,
          paymentProcessingFees: 1400,
          monthlyOperationalCosts: 500,
          adSpend: 4500,
          infrastructureCosts: 100,
          netProfit: 30300,
          netProfitPercent: 26.3,
          roi: 559,
          roas: 25.0,
          unitsSold: 1150,
          orderCount: 425,
          customOrderCount: 25,
          successfulOrders: 400,
          successfulRevenue: 85000,
          refundedOrders: 25,
          refundedRevenue: 5000,
        },
        change: {
          revenue: 10000,
          revenuePercent: 8.7,
          margin: 5000,
          marginPercent: 10.0,
          unitsSold: 100,
          unitsSoldPercent: 8.7,
          orderCount: 25,
          orderCountPercent: 5.9,
        },
      },
    };
    
    const { html, text } = await buildSummaryEmail(testReport);
    
    // Send to the configured email addresses
    await sendEmail(
      config.summaryEmailTo,
      'Test Email - Sales Report (Dark Theme)',
      html,
      text,
      config.alertEmailFrom,
      undefined,
      'Revnitic Reports'
    );
    
    log.info('Test email sent successfully', { 
      to: config.summaryEmailTo,
      from: config.alertEmailFrom 
    });
    
    console.log('✅ Test email sent successfully!');
    console.log(`   To: ${config.summaryEmailTo.join(', ')}`);
    console.log(`   From: Revnitic Reports <${config.alertEmailFrom}>`);
    
  } catch (error) {
    log.error('Failed to send test email', error as Error);
    console.error('❌ Failed to send test email:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('sendTestEmail.ts')) {
  sendTestEmail()
    .then(() => {
      process.exit(0);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

export { sendTestEmail };

