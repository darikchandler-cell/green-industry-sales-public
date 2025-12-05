# Dashboard Console Error Diagnostics

## How to Check Console Errors

### 1. Open Browser Console
- **Chrome/Edge**: Press `F12` or `Ctrl+Shift+J` (Windows) / `Cmd+Option+J` (Mac)
- **Firefox**: Press `F12` or `Ctrl+Shift+K` (Windows) / `Cmd+Option+K` (Mac)
- **Safari**: Enable Developer menu first, then `Cmd+Option+C`

### 2. Check Console Tab
Look for errors in red. Common errors you'll see:

#### Database Column Errors
```
Error: column "payment_processing_fee" does not exist
Error: column "return_cost" does not exist
Error: column "net_margin" does not exist
Error: column "total_cogs" does not exist
Error: column "platform_fee" does not exist
```
**Fix**: Run `setup_dashboard_requirements.sql` migration

#### Database Table Errors
```
Error: relation "monthly_operational_costs" does not exist
Error: relation "google_ads_spend" does not exist
```
**Fix**: Run `setup_dashboard_requirements.sql` migration (google_ads_spend is optional)

#### Database Function Errors
```
Error: function "get_lowest_cogs_from_history" does not exist
```
**Fix**: Run `setup_dashboard_requirements.sql` migration

#### API Errors
```
Error fetching summary: Failed to fetch
Error fetching profitability: 500 Internal Server Error
Error fetching trends: Network request failed
```
**Fix**: Check server logs and database connection

### 3. Check Network Tab
1. Open Network tab in DevTools
2. Refresh the dashboard page
3. Look for failed requests (red status codes)
4. Click on failed requests to see:
   - Request URL
   - Response status (404, 500, etc.)
   - Response body (error message)

### 4. Run Diagnostic Script

Test all API endpoints programmatically:

```bash
# Install tsx if needed
npm install -g tsx

# Run diagnostics
npx tsx apps/web/scripts/test-dashboard-apis.ts
```

This will test all dashboard APIs and report:
- Which endpoints are working
- Which endpoints are failing
- What database structures are missing
- Specific error messages

## Common Console Error Patterns

### Pattern 1: All APIs Failing
**Symptoms**: All API calls return 500 errors
**Cause**: Database connection issue or missing database structures
**Fix**: 
1. Check database connection: `psql $DATABASE_URL -c "SELECT 1;"`
2. Run migration: `psql $DATABASE_URL -f apps/backend/src/migrations/setup_dashboard_requirements.sql`

### Pattern 2: Specific API Failing
**Symptoms**: One API endpoint fails (e.g., profitability)
**Cause**: Missing column or table used by that endpoint
**Fix**: Check the error message for specific missing structure

### Pattern 3: Infinite Loading
**Symptoms**: Loading spinners never stop
**Cause**: API calls hanging or returning empty data
**Fix**: 
1. Check Network tab for hanging requests
2. Check if date range has data: `SELECT COUNT(*) FROM orders WHERE placed_at >= '2024-01-01';`
3. Check browser console for JavaScript errors

### Pattern 4: Partial Data Loading
**Symptoms**: Some cards show data, others don't
**Cause**: Some APIs work, others fail
**Fix**: Check console for specific API errors

## Quick Diagnostic Commands

### Check Database Connection
```bash
psql $DATABASE_URL -c "SELECT version();"
```

### Check Required Columns
```sql
SELECT column_name 
FROM information_schema.columns 
WHERE table_name = 'orders' 
  AND column_name IN (
    'payment_processing_fee', 
    'return_cost', 
    'net_margin', 
    'total_cogs', 
    'platform_fee'
  );
```

### Check Required Tables
```sql
SELECT table_name 
FROM information_schema.tables 
WHERE table_name IN ('monthly_operational_costs', 'google_ads_spend');
```

### Check Required Functions
```sql
SELECT proname 
FROM pg_proc 
WHERE proname = 'get_lowest_cogs_from_history';
```

### Test API Endpoints Manually
```bash
# Test summary endpoint
curl "http://localhost:3003/api/metrics/summary?from=2024-01-01&to=2024-12-31"

# Test profitability endpoint
curl "http://localhost:3003/api/metrics/profitability?from=2024-01-01&to=2024-12-31"

# Test trends endpoint
curl "http://localhost:3003/api/metrics/trends?from=2024-01-01&to=2024-12-31&granularity=day"
```

## Expected Console Output (Working Dashboard)

When the dashboard is working correctly, you should see:
- No red errors in console
- API calls returning 200 status codes
- Data loading in components
- No "Failed to fetch" errors

## Expected Console Output (Broken Dashboard)

When the dashboard is broken, you'll see:
- Red error messages
- Failed API calls (500, 404, or network errors)
- "column does not exist" errors
- "relation does not exist" errors
- "function does not exist" errors

## Next Steps After Identifying Errors

1. **If missing columns/tables/functions**: Run the migration script
2. **If API errors**: Check server logs for detailed error messages
3. **If network errors**: Check if the server is running and accessible
4. **If authentication errors**: Check if you're logged in

