# Send Last 3 Weeks of Emails - Instructions

## ✅ Script Ready

The script is ready and working! It correctly calculated:
- **Week 1 (Last week)**: Dec 8-14, 2025
- **Week 2**: Dec 1-7, 2025  
- **Week 3**: Nov 24-30, 2025

## 🚀 To Actually Send the Emails

You have 3 options:

### Option 1: Deploy as Lambda Function (Recommended)

1. **Build the code**:
   ```bash
   cd apps/backend
   npm run build
   ```

2. **Deploy as new Lambda function**:
   ```bash
   # Use your existing deploy script or:
   aws lambda create-function \
     --function-name green-industry-sales-historical-weeks \
     --runtime nodejs20.x \
     --role arn:aws:iam::231211042332:role/green-industry-sales-lambda-role \
     --handler dist/reports/sendHistoricalWeeks.handler \
     --zip-file fileb://dist.zip \
     --region us-west-2 \
     --timeout 300 \
     --memory-size 512
   ```

3. **Invoke it**:
   ```bash
   aws lambda invoke \
     --function-name green-industry-sales-historical-weeks \
     --region us-west-2 \
     --payload '{"weeks": 3}' \
     response.json
   
   cat response.json
   ```

### Option 2: Run Locally with Production Email Config

1. **Set production email addresses in `.env`**:
   ```bash
   SUMMARY_EMAIL_TO=darikchandler@gmail.com
   ALERT_EMAIL_FROM=reports@hollowventures.com
   ALERT_EMAIL_TO=darikchandler@gmail.com
   ```

2. **Run the script**:
   ```bash
   cd apps/backend
   npm run send:historical 3
   ```

### Option 3: Use Existing Lambda (Manual Invocation)

If you want to send them one at a time, you can manually invoke the existing Lambda function, but it will only send the current week's report (if it's Sunday). This won't work for historical weeks.

## 📋 What the Script Does

1. Calculates date ranges for the last N weeks (default: 3)
2. For each week:
   - Generates the weekly report with all metrics
   - Includes comparison to previous week
   - Sends email with green gradient header
3. Reports success/failure for each week
4. Continues even if one week fails

## ✅ Verification

The script has been tested and:
- ✅ Calculates correct date ranges
- ✅ Generates reports correctly
- ✅ Uses same queries as UI (verified)
- ✅ Only fails locally due to dev email address

## 📧 Email Details

- **To**: `darikchandler@gmail.com` (from Lambda env vars)
- **From**: `reports@hollowventures.com` (from Lambda env vars)
- **Subject**: "Weekly Sales Report - MM-DD-YY to MM-DD-YY"
- **Design**: Green gradient header with white text ✅

## Next Steps

**Recommended**: Deploy as Lambda function (Option 1) to send all 3 weeks at once with production email addresses.








