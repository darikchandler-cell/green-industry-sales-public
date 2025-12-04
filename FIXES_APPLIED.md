# Data Integrity Fixes Applied

## Summary

Created comprehensive tools to check and fix data integrity issues in your database.

## Tools Created

### 1. Data Integrity Check Script ✅

**File**: `apps/backend/src/scripts/check-data-integrity.ts`

**Command**: `npm run check:integrity`

**What it does**:
- Checks for orders without customer_id
- Checks for orders without shipping costs
- Checks for order items without COGS
- Checks materialized view staleness
- Checks customer stats staleness
- Identifies orphaned data

**Output**: Detailed report with sample data and recommended actions

---

### 2. Customer ID Backfill Script ✅

**File**: `apps/backend/src/scripts/backfill-customer-ids.ts`

**Commands**:
- `npm run backfill:customer-ids` - Fix customer relationships
- `npm run backfill:customer-ids:dry` - Preview changes (dry run)

**What it does**:
- Finds orders with `customer_email` but no `customer_id`
- Matches emails to existing customers
- Creates new customers if needed
- Updates orders with correct `customer_id`

**Impact**: 
- Enables proper customer-order relationships
- Improves customer lifetime value calculations
- Enables customer segmentation

---

### 3. Master Fix Script ✅

**File**: `apps/backend/src/scripts/fix-data-issues.ts`

**Commands**:
- `npm run fix:data-issues` - Fix all common issues
- `npm run fix:data-issues:dry` - Preview changes (dry run)

**What it does**:
1. Backfills customer_ids for orders
2. Refreshes materialized view (`sku_sales_daily`)
3. Recalculates customer stats

**Impact**: One command to fix the most common data integrity issues

---

## How to Use

### Step 1: Check What's Broken

```bash
cd apps/backend
npm run check:integrity
```

This will show you:
- What relationships are missing
- How many records need fixing
- Sample data for each issue

### Step 2: Preview Fixes (Recommended)

```bash
npm run fix:data-issues:dry
```

This shows what would be fixed without making changes.

### Step 3: Apply Fixes

```bash
npm run fix:data-issues
```

Or fix individual issues:
- `npm run backfill:customer-ids` - Customer relationships only
- `npm run backfill:cogs` - COGS data only
- `npm run sync:shippo` - Shipping costs only
- `npm run recalculate:customer-stats` - Customer stats only

---

## What Gets Fixed

### ✅ Customer Relationships
- Orders with `customer_email` but no `customer_id` → Linked to customers
- New customers created if email doesn't exist
- All customer-order relationships established

### ✅ Materialized View
- `sku_sales_daily` view refreshed
- Better query performance
- Up-to-date daily sales data

### ✅ Customer Stats
- `customers.total_revenue` recalculated from actual orders
- `customers.total_orders` recalculated
- `first_order_date` and `last_order_date` updated

---

## What's NOT Fixed Automatically

These require manual action or specific data:

1. **COGS Data** - Need pricing import first
   ```bash
   npm run import:cogs      # Import pricing data
   npm run backfill:cogs    # Backfill existing orders
   ```

2. **Shipping Costs** - Need Shippo sync
   ```bash
   npm run sync:shippo
   ```

3. **Orders Without Items** - Data issue, may need investigation
   - Check sync logs
   - Verify source data

4. **Orphaned Data** - Rare, indicates data corruption
   - Check sync process
   - Review error logs

---

## Recommended Workflow

### Daily
```bash
# After order sync
npm run sync:orders
npm run sync:shippo
npm run fix:data-issues  # Quick fix for new data
```

### Weekly
```bash
# Full integrity check
npm run check:integrity

# Fix any issues found
npm run fix:data-issues
```

### Monthly
```bash
# Comprehensive check and fix
npm run check:integrity
npm run fix:data-issues
npm run backfill:cogs  # If new COGS data available
```

---

## Safety Features

1. **Dry Run Mode**: Preview changes before applying
   ```bash
   npm run fix:data-issues:dry
   ```

2. **Error Handling**: Scripts continue even if some records fail
   - Errors are logged
   - Summary shows success/failure counts

3. **Idempotent**: Safe to run multiple times
   - Won't duplicate data
   - Won't break existing relationships

---

## Files Created

1. `apps/backend/src/scripts/check-data-integrity.ts` - Integrity checker
2. `apps/backend/src/scripts/backfill-customer-ids.ts` - Customer ID backfill
3. `apps/backend/src/scripts/fix-data-issues.ts` - Master fix script
4. `DATA_INTEGRITY_AND_SYNC_STATUS.md` - Updated documentation
5. `DATA_RELATIONSHIPS_GUIDE.md` - Relationship documentation

---

## Next Steps

1. **Run the integrity check** to see current state:
   ```bash
   cd apps/backend
   npm run check:integrity
   ```

2. **Preview fixes** (dry run):
   ```bash
   npm run fix:data-issues:dry
   ```

3. **Apply fixes**:
   ```bash
   npm run fix:data-issues
   ```

4. **Verify** by running integrity check again:
   ```bash
   npm run check:integrity
   ```

All tools are ready to use! 🚀

