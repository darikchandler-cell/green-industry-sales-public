# Email Design & Schedule Verification

## ✅ Email Design Updates

### Summary Email (Weekly/Monthly/Quarterly/Yearly Reports)
- **Header Background**: Updated to blue gradient `linear-gradient(135deg, #0ea5e9 0%, #0369a1 100%)`
- **Header Text**: Already white (`#ffffff`) ✅
- **File**: `apps/backend/src/reports/buildSummaryEmail.ts`

### Alert Emails (Critical/Warning/Info)
- **Header Background**: (No change in this pass) remains green gradient `linear-gradient(135deg, #22c55e 0%, #16a34a 100%)`
- **Header Text**: Already white (`#ffffff`) ✅
- **File**: `apps/backend/src/email/buildAlertEmail.ts`
- **Note**: Severity colors (red/yellow/blue) are still used for the alert banner border and icon; summary emails now use the blue header to match refreshed branding.

## ✅ Schedule Verification

### EventBridge Configuration
- **Rule Name**: `green-industry-sales-daily-summary`
- **State**: ✅ ENABLED
- **Schedule**: `cron(0 16 * * ? *)` - Runs daily at 4 PM UTC
- **PST Time**: 8 AM PST (during standard time) / 9 AM PDT (during daylight time)

### Lambda Logic
- **Weekly Reports**: Sent on Sundays when Lambda runs
- **Monthly Reports**: Sent on 1st of month when Lambda runs
- **Quarterly Reports**: Sent on 1st day of quarter when Lambda runs
- **Yearly Reports**: Sent on January 1st when Lambda runs

### Date Range Calculation
- **Fixed**: `priorWeek()` now correctly returns the previous week (not current week)
- **Fixed**: Queries use timestamps instead of dates for proper timezone handling
- **Verification**: Debug script confirms correct date ranges and data retrieval

## Testing

### Test Email Design
```bash
cd apps/backend
npm run send:test          # Test summary email with green gradient
npm run send:alert:info    # Test alert email with green gradient
```

### Test Schedule Logic
```bash
cd apps/backend
npm run debug:weekly       # Verify date range calculation
npm run check:email        # Check email configuration
```

### Manual Lambda Invocation
```bash
aws lambda invoke \
  --function-name green-industry-sales-summary \
  --region us-west-2 \
  --payload '{}' \
  response.json
```

## Expected Results

1. **All email headers** should have:
   - Green gradient background: `#22c55e` to `#16a34a`
   - White text: `#ffffff`
   - Consistent design across all email types

2. **Weekly emails** should:
   - Send on Sundays at 8 AM PST
   - Include sales data from the previous week (Monday-Sunday)
   - Display correct date range in subject and header

3. **Schedule accuracy**:
   - EventBridge runs daily at 4 PM UTC (8 AM PST)
   - Lambda checks day of week/month and sends appropriate reports
   - No reports sent on days that don't match schedule criteria

## Files Modified

1. `apps/backend/src/reports/buildSummaryEmail.ts` - Green gradient header
2. `apps/backend/src/email/buildAlertEmail.ts` - Green gradient header for all severities
3. `apps/backend/src/reports/sendSummary.ts` - Fixed comment about schedule time











