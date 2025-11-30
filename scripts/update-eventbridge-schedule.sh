#!/bin/bash
# Update EventBridge rules to run at 6 AM UTC daily

set -e

REGION="us-west-2"
RULE_NAME="green-industry-sales-daily-summary"

echo "Updating EventBridge rule to run daily at 6 AM UTC..."

aws events put-rule \
  --name "$RULE_NAME" \
  --schedule-expression "cron(0 6 * * ? *)" \
  --state ENABLED \
  --description "Daily summary email check - runs at 6 AM UTC, sends reports based on day of week/month" \
  --region "$REGION"

echo "✅ EventBridge rule updated to run at 6 AM UTC daily"
echo ""
echo "The Lambda function will determine which reports to send:"
echo "  - Weekly: Sundays (prior week)"
echo "  - Monthly: 1st of month (prior month)"
echo "  - Quarterly: 1st day of quarter (prior quarter)"
echo "  - Yearly: January 1st (prior year)"
