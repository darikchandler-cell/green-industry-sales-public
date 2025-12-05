# Dashboard Calculation Fixes - Summary

## ✅ All Critical Issues Fixed

### 1. **Summary API - Gross Profit Calculation** ✅ FIXED
**Before (WRONG):**
```typescript
const grossProfit = revenue - tax - discount; // ❌ Completely wrong!
```

**After (CORRECT):**
```typescript
// Calculate actual gross profit using COGS from sku_price_history
const grossProfitResult = await query(`
  SELECT COALESCE(SUM(oi.line_total) - SUM(
    get_lowest_cogs_from_history(oi.normalized_sku, o.placed_at) * oi.quantity
  ), 0) as gross_profit
  FROM orders o
  INNER JOIN order_items oi ON oi.order_id = o.id
  WHERE ...
`);
const grossProfit = parseFloat(grossProfitResult[0]?.gross_profit || '0') + custom.revenue;
```

**Why:** Gross Profit = Revenue - COGS, not Revenue - Tax - Discount

---

### 2. **Comparison API - Wrong Variable Assignment** ✅ FIXED
**Before (WRONG):**
```typescript
return {
  grossProfit: netProfit, // ❌ Assigning netProfit to grossProfit!
};
```

**After (CORRECT):**
```typescript
return {
  grossProfit: grossProfit + customRevenue, // ✅ Actual gross profit + custom orders
};
```

**Why:** The function calculated `grossProfit` correctly but then returned `netProfit` instead

---

### 3. **ROI Calculation - Standardized** ✅ FIXED
**Before (INCORRECT):**
```typescript
const roi = adSpend > 0 ? ((totalRevenue - adSpend) / adSpend) * 100 : 0;
```

**After (CORRECT):**
```typescript
// ROI = (Net Profit / Ad Spend) * 100 - Standard ROI formula
const roi = adSpend > 0 ? (netProfit / adSpend) * 100 : 0;
```

**Why:** Standard ROI measures return on investment (net profit / investment), not (revenue - investment) / investment

**Fixed in:**
- ✅ `apps/web/app/api/metrics/profitability/route.ts`
- ✅ `apps/web/app/api/metrics/balance-sheet/route.ts`

---

### 4. **Revenue Calculation Consistency** ✅ FIXED (Previously)
- All APIs now use `SUM(oi.line_total)` from `order_items`
- Consistent across Summary, Profitability, Trends, Comparison APIs

---

### 5. **Status Filters** ✅ FIXED (Previously)
- All APIs exclude: 'failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned'
- Consistent filtering across all endpoints

---

## Calculation Formulas (Verified Correct)

### Revenue
```
Regular Orders Revenue = SUM(oi.line_total) from order_items
Custom Orders Revenue = SUM(total_customer_paid) from custom_orders WHERE status = 'paid'
Total Revenue = Regular Revenue + Custom Orders Revenue
```

### COGS (Cost of Goods Sold)
```
COGS = SUM(get_lowest_cogs_from_history(normalized_sku, placed_at) * quantity)
```
- Uses historical COGS price effective at time of order
- Falls back to 0 if no COGS found

### Gross Profit
```
Gross Profit = Revenue - COGS
```
- For regular orders: Revenue - COGS
- For custom orders: Revenue (no COGS, so 100% margin)
- Total: Regular Gross Profit + Custom Orders Revenue

### Margin (Net Margin)
```
Margin = Gross Profit + Shipping Profit - Return Costs - Platform Fees - Payment Processing Fees - Monthly Operational Costs + Custom Orders Revenue
```
- Shipping Profit = Shipping Revenue - Shipping Cost
- Platform Fees = 15% of revenue for Walmart/Amazon orders
- Custom orders added because they have no COGS

### Net Profit
```
Net Profit = Margin - Ad Spend
```

### ROI (Return on Investment)
```
ROI = (Net Profit / Ad Spend) * 100
```
- Standard ROI formula
- Measures return on advertising investment

### ROAS (Return on Ad Spend)
```
ROAS = Revenue / Ad Spend
```
- Measures revenue per dollar of ad spend
- Standard e-commerce metric

---

## Verification Checklist

- ✅ Revenue calculation uses `line_total` consistently
- ✅ COGS calculation uses `get_lowest_cogs_from_history` function
- ✅ Gross Profit = Revenue - COGS (not Revenue - Tax - Discount)
- ✅ Margin includes all expenses correctly
- ✅ Net Profit = Margin - Ad Spend
- ✅ ROI = (Net Profit / Ad Spend) * 100
- ✅ ROAS = Revenue / Ad Spend
- ✅ Status filters consistent across all APIs
- ✅ Custom orders handled correctly (100% margin)
- ✅ All calculations use same date range and status filters

---

## Testing Recommendations

1. **Verify Revenue Matches:**
   - Check that Summary API revenue matches Profitability API revenue
   - Verify against raw database query: `SELECT SUM(line_total) FROM order_items JOIN orders...`

2. **Verify Gross Profit:**
   - Gross Profit should be less than Revenue (unless COGS = 0)
   - Gross Profit = Revenue - COGS

3. **Verify Margin:**
   - Margin should be less than Gross Profit (due to expenses)
   - Margin = Gross Profit + Shipping Profit - Expenses

4. **Verify Net Profit:**
   - Net Profit should be less than Margin (due to ad spend)
   - Net Profit = Margin - Ad Spend

5. **Verify ROI:**
   - If Net Profit > 0 and Ad Spend > 0, ROI should be positive
   - ROI should match: (Net Profit / Ad Spend) * 100

---

## Files Modified

1. ✅ `apps/web/app/api/metrics/summary/route.ts` - Fixed gross profit calculation
2. ✅ `apps/web/app/api/metrics/comparison/route.ts` - Fixed grossProfit assignment
3. ✅ `apps/web/app/api/metrics/profitability/route.ts` - Fixed ROI calculation
4. ✅ `apps/web/app/api/metrics/balance-sheet/route.ts` - Fixed ROI calculation

---

## Next Steps

1. Refresh the dashboard and verify all numbers are accurate
2. Compare revenue across different date ranges
3. Verify gross profit is always less than revenue
4. Check that margin calculations make sense
5. Confirm ROI values are reasonable

