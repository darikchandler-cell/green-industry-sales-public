# Dashboard Calculation Audit & Fixes

## Critical Issues Found

### 1. ❌ **Summary API - Gross Profit Calculation is WRONG**
**Location:** `apps/web/app/api/metrics/summary/route.ts:109`
**Current (WRONG):**
```typescript
const grossProfit = parseFloat(regular.revenue) - parseFloat(regular.tax || '0') - parseFloat(regular.discount || '0');
```
**Problem:** Gross Profit = Revenue - COGS, NOT Revenue - Tax - Discount
- Tax is collected from customer and passed through (not a cost)
- Discount is a reduction in revenue (already reflected in line_total)
- COGS (Cost of Goods Sold) is the actual cost of products

**Fix Required:** Calculate actual COGS using `get_lowest_cogs_from_history` function

---

### 2. ❌ **Comparison API - Wrong Variable Assignment**
**Location:** `apps/web/app/api/metrics/comparison/route.ts:113`
**Current (WRONG):**
```typescript
return {
  grossProfit: netProfit,  // ❌ Assigning netProfit to grossProfit!
};
```
**Problem:** The function calculates `grossProfit` correctly but then assigns `netProfit` to it.

**Fix Required:** Return actual `grossProfit` value

---

### 3. ⚠️ **ROI Calculation - Potentially Incorrect**
**Location:** `apps/web/app/api/metrics/profitability/route.ts:184`
**Current:**
```typescript
const roi = adSpend > 0 ? ((totalRevenue - adSpend) / adSpend) * 100 : 0;
```
**Problem:** This calculates `(Revenue - Ad Spend) / Ad Spend * 100`, which is not standard ROI.
- Standard ROI = (Net Profit / Investment) * 100
- Or: (Revenue - Total Costs) / Total Costs * 100
- Current formula doesn't account for all costs

**Fix Required:** Use `(netProfit / adSpend) * 100` or clarify the metric name

---

### 4. ⚠️ **Custom Orders in Trends - Gross Profit Logic**
**Location:** `apps/web/app/api/metrics/trends/route.ts:86`
**Current:**
```typescript
grossProfit: parseFloat(t.gross_profit) + (custom ? parseFloat(custom.revenue) : 0),
```
**Problem:** Adding full custom revenue to gross profit. Custom orders have no COGS, so this might be intentional, but it's inconsistent with how regular orders are handled.

**Status:** May be intentional (custom orders = 100% profit), but should be documented

---

### 5. ✅ **Revenue Calculation - FIXED**
- Now using `line_total` from `order_items` consistently
- All APIs use same method

---

### 6. ✅ **Status Filters - FIXED**
- All APIs now exclude: 'failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned'

---

## Calculation Formulas Reference

### Revenue
- **Regular Orders:** `SUM(oi.line_total)` from `order_items`
- **Custom Orders:** `SUM(total_customer_paid)` from `custom_orders` where `status = 'paid'`
- **Total Revenue:** Regular Revenue + Custom Orders Revenue

### COGS (Cost of Goods Sold)
- **Method:** `get_lowest_cogs_from_history(normalized_sku, placed_at) * quantity`
- Uses historical COGS price effective at time of order
- Falls back to 0 if no COGS found

### Gross Profit
- **Formula:** `Revenue - COGS`
- **NOT:** Revenue - Tax - Discount (tax is pass-through, discount already in revenue)

### Margin (Net Margin)
- **Formula:** `Gross Profit + Shipping Profit - Return Costs - Platform Fees - Payment Processing Fees - Monthly Operational Costs + Custom Orders Revenue`
- Custom orders added because they have no COGS (100% margin)

### Net Profit
- **Formula:** `Margin - Ad Spend`

### ROI (Return on Investment)
- **Standard Formula:** `(Net Profit / Ad Spend) * 100`
- **Current (needs review):** `((Revenue - Ad Spend) / Ad Spend) * 100`

### ROAS (Return on Ad Spend)
- **Formula:** `Revenue / Ad Spend`
- Standard metric, correctly implemented

---

## Fixes to Apply

1. ✅ Fix Summary API gross profit calculation
2. ✅ Fix Comparison API grossProfit assignment
3. ✅ Review and fix ROI calculation
4. ✅ Document custom orders gross profit logic
5. ✅ Add validation to ensure calculations are consistent

