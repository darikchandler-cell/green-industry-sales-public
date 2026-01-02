# Email System Fix Summary

## Problem Identified

The weekly email was being sent but had no sales data, even though sales existed. Two critical bugs were found:

### Bug 1: Wrong Date Range Calculation
**Issue**: The `priorWeek()` function was returning the **current week** instead of the **previous week** when run on Sunday.

**Example**:
- When Lambda runs on Sunday (Dec 21) at 8 AM PST
- It was calculating Dec 15-21 (current week) instead of Dec 8-14 (previous week)
- This meant it was looking for orders in a week that hadn't completed yet

**Fix**: Updated `priorWeek()` to subtract 7 days when it's Sunday, ensuring it always returns the completed previous week.

### Bug 2: Timezone Issues in Database Queries
**Issue**: The queries were using `::date` type casting which caused timezone conversion issues when comparing with `placed_at` (timestamp) columns.

**Example**:
- Date range: `2025-12-08` to `2025-12-14` (as date strings)
- PostgreSQL would convert these to midnight UTC
- But `placed_at` timestamps might be in different timezones
- This could cause orders to be excluded from the query

**Fix**: Changed all queries to use `::timestamp` comparisons with full ISO timestamp strings instead of date strings.

## Files Changed

1. **`apps/backend/src/utils/dates.ts`**
   - Fixed `priorWeek()` function to correctly calculate the previous week
   - Now properly handles Sunday by subtracting 7 days

2. **`apps/backend/src/reports/summaryQueries.ts`**
   - Changed date comparisons from `$1::date` to `$1::timestamp`
   - Updated all `placed_at` comparisons to use timestamps
   - Fixed monthly_operational_costs and infrastructure_costs queries to cast timestamps to dates

## Testing

The debug script (`npm run debug:weekly`) now shows:
- ✅ Correct date range: Dec 8-14 (previous week)
- ✅ Data found: $782.28 revenue, 1 order, 2 units sold
- ✅ Report generation works correctly

## Next Steps

1. **Deploy the fixes**:
   ```bash
   cd apps/backend
   npm run build
   # Then deploy to Lambda
   ```

2. **Test the weekly email**:
   - Wait for next Sunday, or
   - Manually invoke the Lambda function to test

3. **Verify the email**:
   - Check that the date range in the email subject matches the previous week
   - Verify that sales data appears in the email

## Verification Commands

```bash
# Check date range calculation
cd apps/backend
npm run debug:weekly

# Test email sending
npm run send:summary

# Check email system
npm run check:email
```

## Expected Behavior

- **Weekly emails** are sent on Sundays at 8 AM PST
- **Date range** in email subject should be the previous Monday-Sunday
- **Sales data** should appear in the email if there were orders in that week
- **Timezone** handling should be correct for all date comparisons








