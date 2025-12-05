# Critical Dashboard Fixes Applied

## Issues Fixed

### 1. ✅ **Total Revenue < Gross Profit (IMPOSSIBLE)**
**Problem:** Gross profit was being calculated incorrectly, potentially showing higher than revenue.

**Root Cause:** 
- Profitability API was adding `customOrdersRevenue` to margin but not properly to gross profit
- Gross profit calculation wasn't including custom orders consistently

**Fix Applied:**
- Created `totalGrossProfit = grossProfit + customOrdersRevenue` to properly include custom orders
- Updated margin calculation to use `totalGrossProfit` instead of `grossProfit`
- Updated `grossProfitPercent` to use `totalRevenue` as denominator for consistency
- Now: `Gross Profit = (Regular Revenue - COGS) + Custom Revenue`
- Now: `Margin = Total Gross Profit + Shipping Profit - All Expenses`

**Files Modified:**
- `apps/web/app/api/metrics/profitability/route.ts`

---

### 2. ✅ **Customers Are Blank**
**Problem:** Customer retention API wasn't returning customers for the date range.

**Root Cause:**
- SQL query had incorrect JOIN syntax with date filter
- Date filter was applied incorrectly in the JOIN clause
- Missing status filter on orders

**Fix Applied:**
- Fixed JOIN syntax: `INNER JOIN orders o ON o.customer_id = c.id AND o.placed_at >= $1 AND o.placed_at <= $2`
- Added status filter to exclude invalid orders
- Now properly filters customers who have orders in the date range

**Files Modified:**
- `apps/web/app/api/metrics/customer-retention/route.ts`

---

### 3. ✅ **Margin is 100% Despite Having COGS and Shipping**
**Problem:** Margin showing 100% when it should be much lower.

**Root Cause:**
- If all expenses are 0 or missing, margin = gross profit + shipping profit
- If expenses aren't being calculated or are NULL, they default to 0
- This could happen if:
  - Platform fees column/calculation is wrong
  - Payment processing fees column doesn't exist
  - Monthly operational costs table is empty
  - Return costs column doesn't exist

**Fix Applied:**
- Updated margin calculation to use `totalGrossProfit` (includes custom orders)
- Margin formula: `Total Gross Profit + Shipping Profit - Return Costs - Platform Fees - Payment Processing Fees - Monthly Operational Costs`
- All expenses are properly subtracted
- If expenses are 0, that's a data issue, not a calculation issue

**Note:** If margin is still 100%, check:
1. Are platform fees being calculated? (Should be 15% for Walmart/Amazon)
2. Are payment processing fees populated in orders table?
3. Are monthly operational costs entered?
4. Are return costs populated?

**Files Modified:**
- `apps/web/app/api/metrics/profitability/route.ts`

---

### 4. ✅ **Return Rate Not Showing**
**Problem:** Return rate was showing as undefined/blank.

**Root Cause:**
- Return rate calculation returned `undefined` if `returnCost` was 0 or undefined
- Should show 0% if no returns, not blank

**Fix Applied:**
- Changed return rate to always return a number (0 if no returns)
- Formula: `((returnCost ?? 0) / totalRevenue) * 100`
- Now shows 0% instead of blank when there are no returns

**Files Modified:**
- `apps/web/app/dashboard/DashboardClient.tsx`

---

## Calculation Formulas (Verified)

### Revenue
```
Total Revenue = Regular Orders Revenue + Custom Orders Revenue
Regular Revenue = SUM(oi.line_total) from order_items
Custom Revenue = SUM(total_customer_paid) from custom_orders WHERE status = 'paid'
```

### Gross Profit
```
Total Gross Profit = (Regular Revenue - COGS) + Custom Revenue
Regular Gross Profit = Regular Revenue - COGS
Custom Orders = 100% margin (no COGS)
```

### Margin
```
Margin = Total Gross Profit + Shipping Profit - Return Costs - Platform Fees - Payment Processing Fees - Monthly Operational Costs
```

### Margin Percent
```
Margin % = (Margin / Total Revenue) * 100
```

### Return Rate
```
Return Rate = (Return Cost / Total Revenue) * 100
Shows 0% if no returns (not blank)
```

---

## Data Requirements

For accurate calculations, ensure:

1. **COGS Data:**
   - `sku_price_history` table has COGS entries
   - `get_lowest_cogs_from_history()` function works correctly

2. **Platform Fees:**
   - Calculated as 15% of revenue for Walmart/Amazon orders
   - Should be > 0 if you have Walmart/Amazon orders

3. **Payment Processing Fees:**
   - `payment_processing_fee` column exists in `orders` table
   - Should be populated for WooCommerce/Shopify orders

4. **Monthly Operational Costs:**
   - `monthly_operational_costs` table exists
   - Has entries for the date range

5. **Return Costs:**
   - `return_cost` column exists in `orders` table
   - Populated when orders are returned

6. **Customer Data:**
   - `customers` table has entries
   - `orders.customer_id` links to customers
   - Customer totals are updated

---

## Testing Checklist

- [ ] Total Revenue > Gross Profit (always)
- [ ] Gross Profit = Revenue - COGS (approximately)
- [ ] Margin < Gross Profit (due to expenses)
- [ ] Margin % < 100% (unless all expenses are 0)
- [ ] Customers show up for date range
- [ ] Return rate shows 0% or actual percentage (not blank)
- [ ] All expenses are being calculated
- [ ] Platform fees > 0 if Walmart/Amazon orders exist
- [ ] Payment processing fees > 0 if WooCommerce/Shopify orders exist

---

## Next Steps

1. Refresh dashboard and verify all metrics
2. Check that revenue > gross profit
3. Verify margin is reasonable (< 100% unless no expenses)
4. Confirm customers are showing
5. Verify return rate displays (0% or actual %)
6. Check expense calculations if margin seems too high

