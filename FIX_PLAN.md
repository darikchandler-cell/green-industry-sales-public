# Comprehensive Fix Plan
**Date:** December 6, 2025

This plan addresses issues identified from Event Logs and Data Integrity Checks.

## 🚨 Priority 1: Critical Integration Fixes

### 1. Amazon SP-API Authorization (Event Log: 403 Forbidden)
The Amazon integration is failing due to an invalid/expired refresh token.
**Action Plan:**
- [ ] Run the Amazon credential regeneration script.
- [ ] Verify the new credentials by running a test sync.
- **Command:** `npm run update:amazon-credentials` (We need to verify/create this script)

### 2. Materialized View Missing (Integrity Check)
The `sku_sales_daily` materialized view is missing, which will break the dashboard analytics.
**Action Plan:**
- [ ] Run the dashboard migration script to create the view.
- [ ] Refresh the view to populate data.
- **Command:** `npm run migration:dashboard`

## 🚨 Priority 2: Data Completeness

### 3. COGS Backfill (Integrity Check: 1219 Items missing COGS)
A significant number of order items have revenue but no associated Cost of Goods Sold.
**Action Plan:**
- [ ] Run the COGS backfill script.
- [ ] Verify missing COGS count decreases.
- **Command:** `npm run backfill:cogs`

### 4. Shipping Costs Backfill (Integrity Check: 220 Orders missing costs)
Orders have shipping revenue but no actual shipping cost recorded.
**Action Plan:**
- [ ] Run the Shippo sync backfill.
- **Command:** `npm run sync:shippo-costs`

### 5. Orders Without Items (Integrity Check: 18 Orders)
18 orders exist without any line items. This usually happens when an order sync fails halfway.
**Action Plan:**
- [ ] Inspect these orders (likely WooCommerce or Shopify).
- [ ] Re-sync these specific orders or delete if they are ghosts.

## 🚨 Priority 3: Data Accuracy

### 6. Customer Stats Recalculation (Integrity Check: 597 Stale)
Customer lifetime value stats are out of sync.
**Action Plan:**
- [ ] Run the customer stats recalculation script.
- **Command:** `npm run recalculate:customer-stats` (Need to verify script name)

## Execution Order

1. **Fix Amazon Auth** (Unblocks nightly sync)
2. **Fix Database Schema** (Create Materialized View)
3. **Run Backfills** (COGS & Shipping)
4. **Recalculate Stats** (Customer & Dashboard)

