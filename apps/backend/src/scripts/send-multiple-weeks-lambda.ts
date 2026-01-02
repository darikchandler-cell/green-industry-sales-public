/**
 * Send Multiple Weeks via Lambda Invocation
 * 
 * This script invokes the Lambda function multiple times with different dates
 * to send weekly reports for the last 3 weeks.
 * 
 * Note: This requires the Lambda function to accept a date parameter,
 * or we need to modify the Lambda to accept custom date ranges.
 * 
 * For now, this is a helper script that shows what needs to be done.
 */

// The Lambda function currently doesn't accept date parameters.
// To send historical weeks, we have two options:
// 
// Option 1: Modify the Lambda to accept optional date parameters
// Option 2: Temporarily modify the priorWeek() function to return different weeks
// Option 3: Create a separate Lambda function for sending historical reports
//
// For immediate use, the best approach is to:
// 1. Deploy the send-last-weeks-emails.ts script as a Lambda function
// 2. Or manually invoke the summary Lambda after temporarily changing the date logic

console.log(`
To send the last 3 weeks of emails, you have these options:

Option 1: Deploy the script as a Lambda function
  - Build: cd apps/backend && npm run build
  - Deploy send-last-weeks-emails.ts as a new Lambda function
  - Invoke it: aws lambda invoke --function-name send-last-weeks-emails

Option 2: Run locally with production environment variables
  - Set SUMMARY_EMAIL_TO and ALERT_EMAIL_FROM in your .env
  - Run: npm run send:last-weeks

Option 3: Manually invoke Lambda multiple times (if Lambda accepts date params)
  - This would require modifying the Lambda handler to accept date ranges

The script is ready at: apps/backend/src/scripts/send-last-weeks-emails.ts
`);








