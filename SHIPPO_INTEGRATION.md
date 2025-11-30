# Shippo Integration Guide

## Overview

The Shippo integration fetches actual shipping costs for orders and calculates shipping profit (when customers overpay for shipping). This enables accurate margin calculations that include both product profit and shipping profit.

## Setup

1. **Get Shippo API Key**
   - Sign up at https://goshippo.com
   - Get your API key from the dashboard

2. **Add to Environment**
   ```bash
   # Add to apps/backend/.env
   SHIPPO_API_KEY=your_shippo_api_key_here
   ```

3. **Run Migration**
   ```bash
   # Apply database migration
   psql $NEON_DATABASE_URL -f apps/backend/src/migrations/add_shipping_and_tax.sql
   ```

## How It Works

### Shipping Cost Sync

1. **Automatic Sync**: After each order sync, the system automatically syncs Shippo costs for orders from the last 7 days (if `SHIPPO_API_KEY` is configured).

2. **Manual Sync**: Use the CLI tool to sync costs:
   ```bash
   # Sync last 30 days
   npm run sync:shippo -- --recent
   
   # Sync all orders
   npm run sync:shippo -- --all
   
   # Sync specific orders
   npm run sync:shippo -- --orders 123,456,789
   ```

### Margin Calculations

- **Gross Profit**: Product revenue - COGS
- **Shipping Profit**: Customer paid shipping - Actual Shippo cost
- **Total Margin**: Gross Profit + Shipping Profit
- **Margin %**: (Total Margin / Revenue) × 100

### Shipping Profit Scenarios

1. **Free Shipping** (customer paid $0, actual cost $5)
   - Shipping Profit = $0 (no profit, cost absorbed)

2. **Overpaid Shipping** (customer paid $10, actual cost $5)
   - Shipping Profit = $5 (profit!)

3. **Exact Cost** (customer paid $5, actual cost $5)
   - Shipping Profit = $0 (break even)

## Sales Tax Reports

Tax reports are automatically included in all period summaries (weekly, monthly, quarterly, yearly).

### Tax Report Includes:

- **Total Tax Collected**: Sum of all tax
- **Average Tax Rate**: (Total Tax / Total Revenue) × 100
- **Tax by Country**: Breakdown by shipping country
- **Tax by State**: Breakdown by state within countries

### Tax Report Metrics:

For each location (country/state):
- Order count
- Revenue
- Tax collected
- Tax rate (%)

## Email Reports

All email reports now include:

1. **Key Metrics Section**:
   - Revenue
   - Margin (with Shipping) - dollar and %
   - Gross Profit - dollar and %
   - Shipping Profit (with actual cost)
   - Units Sold
   - Orders

2. **Top SKUs Table**:
   - Revenue
   - Units
   - Margin (dollar and %)

3. **Sales Tax Summary**:
   - Total tax collected
   - Average tax rate
   - Top countries by tax
   - Top states by tax

## Rate Limiting

Shippo API rate limit: **2 requests/second**

The integration automatically:
- Throttles requests to respect rate limits
- Uses exponential backoff on 429 errors
- Batches requests efficiently

## Troubleshooting

### No Shipping Costs Found

If Shippo costs aren't being found:

1. **Check Order ID Mapping**
   - Shippo searches by `order_id` in transaction metadata
   - Ensure your order system stores Shippo transaction IDs with order metadata

2. **Verify API Key**
   ```bash
   # Test API key
   curl -H "Authorization: ShippoToken YOUR_KEY" \
        https://api.goshippo.com/transactions/
   ```

3. **Check Logs**
   ```bash
   # View sync logs
   tail -f logs/sync.log | grep shippo
   ```

### Missing Tax Data

Tax data comes from the `total_tax` field in orders. Ensure:
- WooCommerce: Tax is being calculated and stored
- Shopify: Tax is included in order data
- Amazon/Walmart: Tax may not be available at order level

## Next Steps

After setting up Shippo:

1. **Sync Historical Costs**:
   ```bash
   npm run sync:shippo -- --all
   ```

2. **Verify Data**:
   ```sql
   -- Check orders with shipping profit
   SELECT 
     COUNT(*) as total_orders,
     COUNT(shipping_cost_actual) as with_shippo_data,
     SUM(shipping_profit) as total_shipping_profit
   FROM orders
   WHERE total_shipping > 0;
   ```

3. **View Margin Reports**:
   - Check email reports for margin % including shipping
   - Review top SKUs with margin data
   - Analyze shipping profit trends

