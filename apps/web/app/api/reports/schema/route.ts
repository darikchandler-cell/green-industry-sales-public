/**
 * Report Schema API Route
 * GET /api/reports/schema - Get available tables, columns, and relationships for report builder
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { ALLOWED_TABLES } from '@/lib/ai/schema-context';
import type { TableSchema, Relationship } from '@/lib/reports/types';

// Define table relationships
const RELATIONSHIPS: Relationship[] = [
  {
    type: 'many_to_one',
    from: { table: 'orders', column: 'store_id' },
    to: { table: 'stores', column: 'id' },
    description: 'Orders belong to a store',
  },
  {
    type: 'many_to_one',
    from: { table: 'orders', column: 'customer_id' },
    to: { table: 'customers', column: 'id' },
    description: 'Orders belong to a customer',
  },
  {
    type: 'one_to_many',
    from: { table: 'orders', column: 'id' },
    to: { table: 'order_items', column: 'order_id' },
    description: 'Orders have many order items',
  },
  {
    type: 'many_to_one',
    from: { table: 'order_items', column: 'normalized_sku' },
    to: { table: 'sku_catalog', column: 'normalized_sku' },
    description: 'Order items reference SKU catalog',
  },
  {
    type: 'many_to_one',
    from: { table: 'sku_aliases', column: 'normalized_sku' },
    to: { table: 'sku_catalog', column: 'normalized_sku' },
    description: 'SKU aliases map to SKU catalog',
  },
  {
    type: 'many_to_one',
    from: { table: 'sku_price_history', column: 'normalized_sku' },
    to: { table: 'sku_catalog', column: 'normalized_sku' },
    description: 'Price history references SKU catalog',
  },
  {
    type: 'many_to_one',
    from: { table: 'custom_orders', column: 'customer_id' },
    to: { table: 'customers', column: 'id' },
    description: 'Custom orders belong to a customer',
  },
  {
    type: 'many_to_one',
    from: { table: 'sync_checkpoint', column: 'store_id' },
    to: { table: 'stores', column: 'id' },
    description: 'Sync checkpoints reference stores',
  },
];

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const tables: TableSchema[] = [];

    // Get column information for each allowed table
    for (const tableName of ALLOWED_TABLES) {
      try {
        const columns = await query<{
          column_name: string;
          data_type: string;
          is_nullable: string;
          column_default: string | null;
        }>(
          `SELECT 
            column_name,
            data_type,
            is_nullable,
            column_default
          FROM information_schema.columns
          WHERE table_name = $1
          ORDER BY ordinal_position`,
          [tableName]
        );

        const tableRelationships = RELATIONSHIPS.filter(
          rel => rel.from.table === tableName || rel.to.table === tableName
        );

        tables.push({
          name: tableName,
          columns: columns.map(col => ({
            name: col.column_name,
            type: col.data_type,
            nullable: col.is_nullable === 'YES',
            description: getColumnDescription(tableName, col.column_name),
          })),
          relationships: tableRelationships,
        });
      } catch (error) {
        console.error(`Error fetching schema for table ${tableName}:`, error);
        // Continue with other tables
      }
    }

    // Get filter options (available values for common filter fields)
    const filterOptions = await getFilterOptions();

    return NextResponse.json({
      success: true,
      data: {
        tables,
        filterOptions,
      },
    });
  } catch (error) {
    console.error('Error fetching report schema:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch report schema',
      },
      { status: 500 }
    );
  }
}

function getColumnDescription(table: string, column: string): string | undefined {
  const descriptions: Record<string, Record<string, string>> = {
    orders: {
      status: 'Order status: completed, processing, shipped, delivered, success, successful, paid, refunded, cancelled, canceled, returned, failed, draft, pending',
      placed_at: 'Date and time when the order was placed',
      total_gross: 'Total order amount before discounts',
      total_shipping: 'Shipping amount paid by customer',
      shipping_profit: 'Profit from shipping (overpaid amount)',
    },
    customers: {
      email: 'Customer email address',
      total_revenue: 'Aggregated revenue (may be stale - prefer calculating from orders)',
    },
    order_items: {
      quantity: 'Number of units in this line item',
      line_total: 'Total price for this line item',
      normalized_sku: 'Normalized SKU identifier',
    },
    sku_catalog: {
      category: 'Product category (use get_normalized_category() for normalized value)',
      brand: 'Product brand',
    },
  };

  return descriptions[table]?.[column];
}

async function getFilterOptions() {
  try {
    // Get available order statuses
    const statuses = await query<{ status: string }>(
      `SELECT DISTINCT status 
       FROM orders 
       WHERE status IS NOT NULL 
       ORDER BY status`
    );

    // Get available stores
    const stores = await query<{ id: number; code: string; name: string; platform: string }>(
      `SELECT id, code, name, platform 
       FROM stores 
       WHERE is_active = true 
       ORDER BY platform, name`
    );

    // Get available categories (normalized)
    const categories = await query<{ category: string }>(
      `SELECT DISTINCT get_normalized_category(category) as category
       FROM sku_catalog
       WHERE category IS NOT NULL
       ORDER BY category`
    );

    // Get available brands
    const brands = await query<{ brand: string }>(
      `SELECT DISTINCT brand 
       FROM sku_catalog 
       WHERE brand IS NOT NULL 
       ORDER BY brand`
    );

    // Get available platforms
    const platforms = await query<{ platform: string }>(
      `SELECT DISTINCT platform 
       FROM stores 
       WHERE is_active = true 
       ORDER BY platform`
    );

    return {
      statuses: statuses.map(s => s.status),
      stores: stores.map(s => ({ id: s.id, code: s.code, name: s.name, platform: s.platform })),
      categories: categories.map(c => c.category),
      brands: brands.map(b => b.brand),
      platforms: platforms.map(p => p.platform),
    };
  } catch (error) {
    console.error('Error fetching filter options:', error);
    return {
      statuses: [],
      stores: [],
      categories: [],
      brands: [],
      platforms: [],
    };
  }
}


