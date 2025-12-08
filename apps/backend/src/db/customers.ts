/**
 * Customer Database Operations
 * 
 * Handles customer creation, updates, and lookups
 */

import { query, queryOne } from '../db.js';
import type { Customer } from '../models.js';
import { normalizePhone } from '../utils/phoneNormalization.js';
import { normalizeCountry, normalizeState } from '../utils/geographic.js';

/**
 * Find or create customer by email/phone
 */
export async function findOrCreateCustomer(data: {
  email?: string | null;
  phone?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  company?: string | null;
  billingCountry?: string | null;
  billingState?: string | null;
  billingCity?: string | null;
  billingPostcode?: string | null;
  shippingCountry?: string | null;
  shippingState?: string | null;
  shippingCity?: string | null;
  shippingPostcode?: string | null;
}): Promise<number> {
  // Normalize phone number before matching
  const normalizedPhone = normalizePhone(data.phone);
  
  // Try to find existing customer by email or normalized phone
  let customer: Customer | null = null;
  
  if (data.email) {
    customer = await queryOne<Customer>(
      `SELECT * FROM customers WHERE email = $1`,
      [data.email]
    );
  }
  
  if (!customer && normalizedPhone) {
    customer = await queryOne<Customer>(
      `SELECT * FROM customers WHERE phone = $1`,
      [normalizedPhone]
    );
  }
  
  if (customer) {
    // Update customer info if we have new data (with normalized phone)
    await updateCustomer(customer.id, { ...data, phone: normalizedPhone });
    return customer.id;
  }
  
  // Normalize country and state values
  const normalizedBillingCountry = data.billingCountry ? normalizeCountry(data.billingCountry) : null;
  const normalizedBillingState = data.billingState ? normalizeState(data.billingState, normalizedBillingCountry || undefined) : null;
  const normalizedShippingCountry = data.shippingCountry ? normalizeCountry(data.shippingCountry) : null;
  const normalizedShippingState = data.shippingState ? normalizeState(data.shippingState, normalizedShippingCountry || undefined) : null;
  
  // Create new customer with normalized phone and geographic data
  const result = await query<{ id: number }>(
    `INSERT INTO customers (
      email, phone, first_name, last_name, company,
      billing_country, billing_state, billing_city, billing_postcode,
      shipping_country, shipping_state, shipping_city, shipping_postcode,
      total_orders, total_revenue
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 0, 0)
    RETURNING id`,
    [
      data.email || null,
      normalizedPhone,
      data.firstName || null,
      data.lastName || null,
      data.company || null,
      normalizedBillingCountry !== 'Unknown' ? normalizedBillingCountry : null,
      normalizedBillingState !== 'Unknown' ? normalizedBillingState : null,
      data.billingCity || null,
      data.billingPostcode || null,
      normalizedShippingCountry !== 'Unknown' ? normalizedShippingCountry : null,
      normalizedShippingState !== 'Unknown' ? normalizedShippingState : null,
      data.shippingCity || null,
      data.shippingPostcode || null,
    ]
  );
  
  return result[0].id;
}

/**
 * Update customer information
 */
export async function updateCustomer(
  customerId: number,
  data: Partial<{
    email: string | null;
    phone: string | null;
    firstName: string | null;
    lastName: string | null;
    company: string | null;
    billingCountry: string | null;
    billingState: string | null;
    billingCity: string | null;
    billingPostcode: string | null;
    shippingCountry: string | null;
    shippingState: string | null;
    shippingCity: string | null;
    shippingPostcode: string | null;
  }>
): Promise<void> {
  const updates: string[] = [];
  const params: any[] = [];
  let paramIndex = 1;
  
  if (data.email !== undefined) {
    updates.push(`email = $${paramIndex++}`);
    params.push(data.email);
  }
  if (data.phone !== undefined) {
    // Normalize phone before storing
    const normalizedPhone = normalizePhone(data.phone);
    updates.push(`phone = $${paramIndex++}`);
    params.push(normalizedPhone);
  }
  if (data.firstName !== undefined) {
    updates.push(`first_name = $${paramIndex++}`);
    params.push(data.firstName);
  }
  if (data.lastName !== undefined) {
    updates.push(`last_name = $${paramIndex++}`);
    params.push(data.lastName);
  }
  if (data.company !== undefined) {
    updates.push(`company = $${paramIndex++}`);
    params.push(data.company);
  }
  if (data.billingCountry !== undefined) {
    const normalized = data.billingCountry ? normalizeCountry(data.billingCountry) : null;
    updates.push(`billing_country = $${paramIndex++}`);
    params.push(normalized !== 'Unknown' ? normalized : null);
  }
  if (data.billingState !== undefined) {
    // Need billing country to properly normalize state
    const countryForState = data.billingCountry ? normalizeCountry(data.billingCountry) : undefined;
    const normalized = data.billingState ? normalizeState(data.billingState, countryForState) : null;
    updates.push(`billing_state = $${paramIndex++}`);
    params.push(normalized !== 'Unknown' ? normalized : null);
  }
  if (data.billingCity !== undefined) {
    updates.push(`billing_city = $${paramIndex++}`);
    params.push(data.billingCity);
  }
  if (data.billingPostcode !== undefined) {
    updates.push(`billing_postcode = $${paramIndex++}`);
    params.push(data.billingPostcode);
  }
  if (data.shippingCountry !== undefined) {
    const normalized = data.shippingCountry ? normalizeCountry(data.shippingCountry) : null;
    updates.push(`shipping_country = $${paramIndex++}`);
    params.push(normalized !== 'Unknown' ? normalized : null);
  }
  if (data.shippingState !== undefined) {
    // Need shipping country to properly normalize state
    const countryForState = data.shippingCountry ? normalizeCountry(data.shippingCountry) : undefined;
    const normalized = data.shippingState ? normalizeState(data.shippingState, countryForState) : null;
    updates.push(`shipping_state = $${paramIndex++}`);
    params.push(normalized !== 'Unknown' ? normalized : null);
  }
  if (data.shippingCity !== undefined) {
    updates.push(`shipping_city = $${paramIndex++}`);
    params.push(data.shippingCity);
  }
  if (data.shippingPostcode !== undefined) {
    updates.push(`shipping_postcode = $${paramIndex++}`);
    params.push(data.shippingPostcode);
  }
  
  if (updates.length === 0) {
    return;
  }
  
  updates.push(`updated_at = NOW()`);
  params.push(customerId);
  
  await query(
    `UPDATE customers SET ${updates.join(', ')} WHERE id = $${paramIndex}`,
    params
  );
}

/**
 * Update customer order statistics
 */
export async function updateCustomerStats(
  customerId: number,
  orderDate: Date,
  orderAmount: number
): Promise<void> {
  await query(
    `UPDATE customers
     SET total_orders = total_orders + 1,
         total_revenue = total_revenue + $1,
         first_order_date = COALESCE(first_order_date, $2),
         last_order_date = GREATEST(COALESCE(last_order_date, $2), $2),
         updated_at = NOW()
     WHERE id = $3`,
    [orderAmount, orderDate, customerId]
  );
}

/**
 * Get customer by ID
 */
export async function getCustomerById(customerId: number): Promise<Customer | null> {
  return await queryOne<Customer>(
    `SELECT * FROM customers WHERE id = $1`,
    [customerId]
  );
}

/**
 * Search customers by email or phone
 */
export async function searchCustomers(
  email?: string,
  phone?: string
): Promise<Customer[]> {
  if (email && phone) {
    return await query<Customer>(
      `SELECT * FROM customers 
       WHERE email = $1 OR phone = $2
       ORDER BY last_order_date DESC NULLS LAST`,
      [email, phone]
    );
  } else if (email) {
    return await query<Customer>(
      `SELECT * FROM customers 
       WHERE email = $1
       ORDER BY last_order_date DESC NULLS LAST`,
      [email]
    );
  } else if (phone) {
    return await query<Customer>(
      `SELECT * FROM customers 
       WHERE phone = $1
       ORDER BY last_order_date DESC NULLS LAST`,
      [phone]
    );
  }
  
  return [];
}

/**
 * Get top customers by revenue
 */
export async function getTopCustomers(limit: number = 10): Promise<Customer[]> {
  return await query<Customer>(
    `SELECT * FROM customers
     WHERE total_revenue > 0
     ORDER BY total_revenue DESC
     LIMIT $1`,
    [limit]
  );
}

/**
 * Get customer total spend across all stores
 * Returns customer info, total revenue, order count, stores list, and breakdown by store
 */
export interface CustomerSpendResponse {
  customer: Customer;
  totalRevenue: number;
  orderCount: number;
  stores: string[];
  breakdown: Array<{ store: string; platform: string; revenue: number; orderCount: number }>;
}

export async function getCustomerTotalSpend(
  email?: string,
  phone?: string
): Promise<CustomerSpendResponse | null> {
  // Normalize phone if provided
  const normalizedPhone = normalizePhone(phone);
  
  if (!email && !normalizedPhone) {
    return null;
  }
  
  // Find customer by email or normalized phone
  let customer: Customer | null = null;
  
  if (email) {
    customer = await queryOne<Customer>(
      `SELECT * FROM customers WHERE email = $1`,
      [email]
    );
  }
  
  if (!customer && normalizedPhone) {
    customer = await queryOne<Customer>(
      `SELECT * FROM customers WHERE phone = $1`,
      [normalizedPhone]
    );
  }
  
  if (!customer) {
    return null;
  }
  
  // Get total spend from view
  const spendData = await queryOne<{
    customer_id: number;
    email: string | null;
    phone: string | null;
    total_revenue: number;
    order_count: number;
    store_list: string[];
  }>(
    `SELECT * FROM customer_total_spend_view WHERE customer_id = $1`,
    [customer.id]
  );
  
  if (!spendData) {
    return {
      customer,
      totalRevenue: 0,
      orderCount: 0,
      stores: [],
      breakdown: [],
    };
  }
  
  // Get breakdown by store/platform
  // Note: custom_orders don't have store_id, so we handle them separately
  const orderBreakdown = await query<{
    store_name: string;
    platform: string;
    revenue: number;
    order_count: number;
  }>(
    `SELECT 
      s.name AS store_name,
      s.platform,
      COALESCE(SUM(o.total_gross), 0) AS revenue,
      COUNT(DISTINCT o.id) AS order_count
    FROM customers c
    INNER JOIN orders o ON o.customer_id = c.id 
      AND o.status IN ('completed', 'paid', 'success', 'successful', 'processing', 'shipped', 'delivered')
    INNER JOIN stores s ON s.id = o.store_id
    WHERE c.id = $1
    GROUP BY s.id, s.name, s.platform
    HAVING COUNT(DISTINCT o.id) > 0
    ORDER BY revenue DESC`,
    [customer.id]
  );
  
  // Get custom orders (Stripe) separately
  const customOrdersData = await queryOne<{
    revenue: number;
    order_count: number;
  }>(
    `SELECT 
      COALESCE(SUM(total_customer_paid), 0) AS revenue,
      COUNT(*) AS order_count
    FROM custom_orders
    WHERE customer_id = $1 AND status = 'paid'`,
    [customer.id]
  );
  
  const breakdown: Array<{ store: string; platform: string; revenue: number; orderCount: number }> = [
    ...orderBreakdown.map(b => ({
      store: b.store_name || 'Unknown',
      platform: b.platform,
      revenue: Number(b.revenue) || 0,
      orderCount: Number(b.order_count) || 0,
    })),
  ];
  
  // Add custom orders as separate entry if they exist
  if (customOrdersData && Number(customOrdersData.order_count) > 0) {
    breakdown.push({
      store: 'Stripe Custom Orders',
      platform: 'stripe',
      revenue: Number(customOrdersData.revenue) || 0,
      orderCount: Number(customOrdersData.order_count) || 0,
    });
  }
  
  return {
    customer,
    totalRevenue: Number(spendData.total_revenue) || 0,
    orderCount: Number(spendData.order_count) || 0,
    stores: spendData.store_list || [],
    breakdown: breakdown.sort((a, b) => b.revenue - a.revenue), // Sort by revenue descending
  };
}

