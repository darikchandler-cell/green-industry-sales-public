# Dashboard Database Setup Guide

## Problem
The dashboard at `/dashboard` is showing endless loading bars and blank screens. This is because some required database structures are missing.

## Solution

Run the migration script to add all missing database structures:

```bash
# Option 1: Using psql directly
psql $DATABASE_URL -f apps/backend/src/migrations/setup_dashboard_requirements.sql

# Option 2: Using the backend migration runner
cd apps/backend
npm run migrate:run setup_dashboard_requirements.sql
```

## What This Migration Adds

### 1. **payment_processing_fee column** (orders table)
- Tracks Stripe/payment processor fees (2.9% + $0.30 per transaction)
- Used for WooCommerce and Shopify orders
- Required for accurate net profit calculations

### 2. **return_cost column** (orders table)
- Tracks return label costs from Shippo
- Separate from outbound shipping costs
- Required for accurate expense breakdown

### 3. **monthly_operational_costs table**
- Tracks monthly operational expenses (e.g., Shopify subscription $30/month)
- Required for accurate profitability calculations
- Structure:
  - `store_id` - Which store this cost applies to
  - `month` - First day of the month (YYYY-MM-01)
  - `cost_type` - Type of cost (e.g., 'shopify_subscription')
  - `amount` - Cost amount

### 4. **get_lowest_cogs_from_history function**
- Database function that retrieves the lowest COGS price for a SKU at order time
- Required for accurate profit calculations in trends and platform comparison
- Uses `sku_price_history` table to get historical pricing

## Verification

After running the migration, verify everything is set up:

```sql
-- Check if columns exist
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'orders' 
  AND column_name IN ('payment_processing_fee', 'return_cost', 'net_margin', 'total_cogs', 'platform_fee');

-- Check if table exists
SELECT EXISTS (
  SELECT 1 FROM information_schema.tables 
  WHERE table_name = 'monthly_operational_costs'
);

-- Check if function exists
SELECT EXISTS (
  SELECT 1 FROM pg_proc 
  WHERE proname = 'get_lowest_cogs_from_history'
);
```

## Optional: Add Sample Data

If you want to test the dashboard with sample operational costs:

```sql
-- Add sample Shopify subscription cost for a store
INSERT INTO monthly_operational_costs (store_id, month, cost_type, amount, description)
SELECT 
  id,
  DATE_TRUNC('month', CURRENT_DATE)::date,
  'shopify_subscription',
  30.00,
  'Monthly Shopify subscription fee'
FROM stores
WHERE platform = 'shopify' AND is_active = TRUE
LIMIT 1
ON CONFLICT (store_id, month, cost_type) DO NOTHING;
```

## Troubleshooting

### If migration fails:
1. Check database connection: `psql $DATABASE_URL -c "SELECT 1;"`
2. Check if you have permissions to alter tables
3. Check if tables exist: `\dt` in psql

### If dashboard still shows loading:
1. Check browser console for specific API errors
2. Check network tab to see which API calls are failing
3. Verify the API routes are accessible: `curl http://localhost:3003/api/metrics/summary?from=2024-01-01&to=2024-12-31`

### Common Issues:

**Error: column "payment_processing_fee" does not exist**
- Run the migration script above

**Error: function "get_lowest_cogs_from_history" does not exist**
- The migration should create this, but if it fails, run `add_lowest_cogs_function.sql` separately

**Error: relation "monthly_operational_costs" does not exist**
- Run the migration script above

**Dashboard shows 0 for all metrics**
- Check if you have orders in the database: `SELECT COUNT(*) FROM orders;`
- Check if orders have valid dates: `SELECT MIN(placed_at), MAX(placed_at) FROM orders;`
- Check if date range picker is selecting a valid range

## Next Steps

After running the migration:
1. Refresh the dashboard page
2. Select a date range that has data
3. Check the browser console for any remaining errors
4. Verify all charts and metrics are loading

