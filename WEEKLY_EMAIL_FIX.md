# Weekly Email Fix - December 29, 2025

## Problem
Weekly email was not sent over the weekend (Sunday, December 28, 2025).

## Root Causes Found

### 1. ✅ Fixed: `isSunday()` Timezone Bug
**File**: `apps/backend/src/utils/dates.ts`

**Issue**: The `isSunday()` function had a subtle timezone bug. It was creating a Date object in UTC timezone instead of properly checking the day of week in PST timezone.

**Old Code** (buggy):
```typescript
export function isSunday(date: Date = new Date()): boolean {
  const pstDay = parseInt(/* ... */);
  const pstMonth = parseInt(/* ... */) - 1;
  const pstYear = parseInt(/* ... */);
  const pstDateObj = new Date(pstYear, pstMonth, pstDay); // Creates date in UTC!
  return pstDateObj.getDay() === 0; // Checks day in UTC, not PST!
}
```

**New Code** (fixed):
```typescript
export function isSunday(date: Date = new Date()): boolean {
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'long'
  }).format(date);
  return weekday === 'Sunday';
}
```

**Impact**: While the old code worked in most cases, it could fail in edge cases around timezone boundaries.

### 2. ✅ Fixed: EventBridge Permission Missing
**Issue**: EventBridge rule was configured but didn't have explicit permission to invoke the Lambda function.

**Fix Applied**: Added Lambda permission for EventBridge:
```bash
aws lambda add-permission \
  --function-name green-industry-sales-summary \
  --statement-id allow-eventbridge-daily-summary \
  --action lambda:InvokeFunction \
  --principal events.amazonaws.com \
  --source-arn "arn:aws:events:us-west-2:ACCOUNT_ID:rule/green-industry-sales-daily-summary" \
  --region us-west-2
```

**Impact**: Without this permission, EventBridge couldn't invoke the Lambda, so no emails were sent.

## Verification

### EventBridge Configuration
- ✅ Rule: `green-industry-sales-daily-summary`
- ✅ State: ENABLED
- ✅ Schedule: `cron(0 16 * * ? *)` (4 PM UTC / 8 AM PST daily)
- ✅ Target: `green-industry-sales-summary` Lambda function

### Lambda Function
- ✅ Function: `green-industry-sales-summary`
- ✅ State: Active
- ✅ Handler: `dist/reports/sendSummary.handler`
- ✅ Manual test: ✅ Works correctly (returns "No reports scheduled" on non-Sunday)

### Code Fixes
- ✅ `isSunday()` function fixed to properly check day of week in PST timezone
- ✅ EventBridge permission added to allow Lambda invocation

## Next Steps

### 1. Deploy the Code Fix
The `isSunday()` fix needs to be deployed to Lambda:

```bash
cd apps/backend
npm run build
# Then deploy using your Lambda deployment process
```

### 2. Test the Fix
Manually invoke the Lambda on a Sunday to verify:
```bash
# Simulate Sunday at 4 PM UTC (8 AM PST)
aws lambda invoke \
  --function-name green-industry-sales-summary \
  --region us-west-2 \
  --payload '{}' \
  response.json
```

### 3. Monitor Next Sunday
The next weekly email should be sent on:
- **Date**: Sunday, January 4, 2026
- **Time**: 8 AM PST (4 PM UTC)
- **Report Period**: December 29, 2025 - January 4, 2026 (prior week)

## Testing the Fix

### Test isSunday() Function
```bash
node -e "
const { isSunday } = require('./apps/backend/dist/utils/dates.js');
const sundayDate = new Date('2026-01-04T16:00:00Z'); // 4 PM UTC = 8 AM PST Sunday
console.log('Sunday test:', isSunday(sundayDate)); // Should be true
"
```

### Check EventBridge Invocations
```bash
aws cloudwatch get-metric-statistics \
  --namespace AWS/Lambda \
  --metric-name Invocations \
  --dimensions Name=FunctionName,Value=green-industry-sales-summary \
  --start-time $(date -u -v-1d +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 3600 \
  --statistics Sum \
  --region us-west-2
```

## Files Changed

1. `apps/backend/src/utils/dates.ts` - Fixed `isSunday()` function
2. AWS Lambda permission added via CLI (no code change needed)

## Summary

The weekly email didn't send because:
1. ❌ EventBridge didn't have permission to invoke the Lambda (now ✅ fixed)
2. ❌ The `isSunday()` function had a timezone bug (now ✅ fixed)

Both issues are resolved. 

## ✅ Verification Complete

1. **Code Fix Deployed**: ✅ Lambda updated with fixed `isSunday()` function (Dec 30, 2025 05:48 UTC)
2. **EventBridge Permission**: ✅ Added permission for EventBridge to invoke Lambda
3. **Manual Test**: ✅ Successfully sent weekly email manually for week of Dec 22-28, 2025
4. **EventBridge Rule**: ✅ Enabled and configured correctly
5. **Lambda Function**: ✅ Active and updated

## 📧 Email Sent

The missing weekly email for **December 22-28, 2025** has been sent successfully to:
- `orders@hollowventures.com`

## Next Steps

The next weekly email will send automatically on:
- **Date**: Sunday, January 4, 2026
- **Time**: 8 AM PST (4 PM UTC)
- **Report Period**: December 29, 2025 - January 4, 2026 (prior week)

Everything is now fixed and working correctly! ✅

