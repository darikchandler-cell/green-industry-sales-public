/**
 * Customer Database Operations
 * 
 * Handles customer creation, updates, and lookups
 */

import { query, queryOne } from '../db.js';
import type { Customer } from '../models.js';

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
  // Try to find existing customer by email or phone
  let customer: Customer | null = null;
  
  if (data.email) {
    customer = await queryOne<Customer>(
      `SELECT * FROM customers WHERE email = $1`,
      [data.email]
    );
  }
  
  if (!customer && data.phone) {
    customer = await queryOne<Customer>(
      `SELECT * FROM customers WHERE phone = $1`,
      [data.phone]
    );
  }
  
  if (customer) {
    // Update customer info if we have new data
    await updateCustomer(customer.id, data);
    return customer.id;
  }
  
  // Create new customer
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
      data.phone || null,
      data.firstName || null,
      data.lastName || null,
      data.company || null,
      data.billingCountry || null,
      data.billingState || null,
      data.billingCity || null,
      data.billingPostcode || null,
      data.shippingCountry || null,
      data.shippingState || null,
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
    updates.push(`phone = $${paramIndex++}`);
    params.push(data.phone);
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
    updates.push(`billing_country = $${paramIndex++}`);
    params.push(data.billingCountry);
  }
  if (data.billingState !== undefined) {
    updates.push(`billing_state = $${paramIndex++}`);
    params.push(data.billingState);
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
    updates.push(`shipping_country = $${paramIndex++}`);
    params.push(data.shippingCountry);
  }
  if (data.shippingState !== undefined) {
    updates.push(`shipping_state = $${paramIndex++}`);
    params.push(data.shippingState);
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

