/**
 * Customer API Routes
 * 
 * Endpoints for customer search and reporting
 */

import { Router } from 'express';
import { query } from '../../db.js';
import { searchCustomers, getTopCustomers } from '../../db/customers.js';
import { normalizeCountry, normalizeState } from '../../utils/geographic.js';

const router = Router();

/**
 * Search customers by email or phone
 * GET /customers/search?email=...&phone=...
 */
router.get('/search', async (req, res) => {
  try {
    const { email, phone } = req.query;
    
    if (!email && !phone) {
      return res.status(400).json({
        success: false,
        error: 'Must provide email or phone parameter',
      });
    }
    
    const customers = await searchCustomers(
      email as string | undefined,
      phone as string | undefined
    );
    
    // Get orders for each customer
    const customersWithOrders = await Promise.all(
      customers.map(async (customer) => {
        const orders = await query<{
          id: number;
          external_order_id: string;
          order_number: string | null;
          placed_at: Date;
          total_gross: number | null;
          store_name: string;
          platform: string;
        }>(
          `SELECT 
            o.id,
            o.external_order_id,
            o.order_number,
            o.placed_at,
            o.total_gross,
            s.name as store_name,
            s.platform
          FROM orders o
          JOIN stores s ON s.id = o.store_id
          WHERE o.customer_id = $1
          ORDER BY o.placed_at DESC
          LIMIT 50`,
          [customer.id]
        );
        
        // Get custom orders
        const customOrders = await query<{
          id: number;
          stripe_payment_intent_id: string | null;
          stripe_invoice_id: string | null;
          order_type: string;
          placed_at: Date;
          total_customer_paid: number;
        }>(
          `SELECT 
            id,
            stripe_payment_intent_id,
            stripe_invoice_id,
            order_type,
            placed_at,
            total_customer_paid
          FROM custom_orders
          WHERE customer_id = $1
          ORDER BY placed_at DESC
          LIMIT 50`,
          [customer.id]
        );
        
        return {
          ...customer,
          orders: orders.map(o => ({
            id: o.id,
            externalOrderId: o.external_order_id,
            orderNumber: o.order_number,
            placedAt: o.placed_at,
            totalGross: o.total_gross,
            storeName: o.store_name,
            platform: o.platform,
          })),
          customOrders: customOrders.map(co => ({
            id: co.id,
            stripePaymentIntentId: co.stripe_payment_intent_id,
            stripeInvoiceId: co.stripe_invoice_id,
            orderType: co.order_type,
            placedAt: co.placed_at,
            totalCustomerPaid: co.total_customer_paid,
          })),
        };
      })
    );
    
    res.json({
      success: true,
      data: customersWithOrders,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * Get top customers by revenue
 * GET /customers/top?limit=10
 */
router.get('/top', async (req, res) => {
  try {
    const limit = parseInt(req.query.limit as string) || 10;
    const customers = await getTopCustomers(limit);
    
    res.json({
      success: true,
      data: customers,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * Get customer analytics
 * GET /customers/analytics
 */
router.get('/analytics', async (req, res) => {
  try {
    const { from, to } = req.query;
    
    if (!from || !to) {
      return res.status(400).json({
        success: false,
        error: 'Must provide from and to date parameters (YYYY-MM-DD)',
      });
    }
    
    // Top customers in period
    const topCustomers = await query<{
      customer_id: number | null;
      customer_email: string | null;
      customer_name: string | null;
      order_count: string;
      revenue: string;
    }>(
      `SELECT
        c.id as customer_id,
        c.email as customer_email,
        CONCAT(c.first_name, ' ', c.last_name) as customer_name,
        COUNT(DISTINCT o.id) as order_count,
        COALESCE(SUM(o.total_gross), 0) as revenue
      FROM customers c
      JOIN orders o ON o.customer_id = c.id
      WHERE o.placed_at >= $1::date AND o.placed_at <= $2::date
      GROUP BY c.id, c.email, c.first_name, c.last_name
      ORDER BY revenue DESC
      LIMIT 20`,
      [from, to]
    );
    
    // Geographic distribution
    const geographic = await query<{
      country: string | null;
      state: string | null;
      order_count: string;
      revenue: string;
    }>(
      `SELECT
        COALESCE(o.shipping_country, c.shipping_country) as country,
        COALESCE(o.shipping_state, c.shipping_state) as state,
        COUNT(DISTINCT o.id) as order_count,
        COALESCE(SUM(o.total_gross), 0) as revenue
      FROM orders o
      LEFT JOIN customers c ON c.id = o.customer_id
      WHERE o.placed_at >= $1::date AND o.placed_at <= $2::date
        AND (o.shipping_country IS NOT NULL OR c.shipping_country IS NOT NULL)
      GROUP BY COALESCE(o.shipping_country, c.shipping_country), 
               COALESCE(o.shipping_state, c.shipping_state)
      ORDER BY revenue DESC
      LIMIT 50`,
      [from, to]
    );
    
    // Normalize and re-aggregate geographic data
    const normalizedGeoMap = geographic.reduce((acc, g) => {
      const country = normalizeCountry(g.country);
      const state = normalizeState(g.state, country);
      const key = `${country}|${state}`;
      if (!acc[key]) {
        acc[key] = { country, state, orderCount: 0, revenue: 0 };
      }
      acc[key].orderCount += parseInt(g.order_count || '0');
      acc[key].revenue += parseFloat(g.revenue || '0');
      return acc;
    }, {} as Record<string, { country: string; state: string; orderCount: number; revenue: number }>);

    res.json({
      success: true,
      data: {
        topCustomers: topCustomers.map(c => ({
          customerId: c.customer_id,
          email: c.customer_email,
          name: c.customer_name,
          orderCount: parseInt(c.order_count || '0'),
          revenue: parseFloat(c.revenue || '0'),
        })),
        geographic: Object.values(normalizedGeoMap).sort((a, b) => b.revenue - a.revenue),
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

