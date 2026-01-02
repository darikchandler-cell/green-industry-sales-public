#!/bin/bash
# Setup EventBridge schedule for resilient historical backfill
# This runs weekly to catch up any missing orders

set -e

PROJECT_NAME="green-industry-sales"
REGION="us-west-2"

# EventBridge rule for weekly backfill (runs Sunday at 3 AM UTC / Saturday 7 PM PST)
RULE_NAME="${PROJECT_NAME}-weekly-backfill"
echo "Creating EventBridge rule: $RULE_NAME"

aws events put-rule \
  --name "$RULE_NAME" \
  --schedule-expression "cron(0 3 ? * SUN *)" \
  --state ENABLED \
  --description "Weekly resilient historical backfill for $PROJECT_NAME - runs Sunday at 3 AM UTC (Saturday 7 PM PST), syncs last month of orders for stores that need it" \
  --region "$REGION" || echo "Rule may already exist"

echo ""
echo "✅ EventBridge rule created: $RULE_NAME"
echo "   Schedule: Every Sunday at 3 AM UTC (Saturday 7 PM PST)"
echo ""
echo "Next steps:"
echo "1. Deploy the Lambda function: historicalSyncAllResilientLambda"
echo "2. Add the Lambda as a target to this EventBridge rule"
echo "3. The backfill will run automatically every week"
echo ""
echo "To add the Lambda target, run:"
echo "aws events put-targets \\"
echo "  --rule $RULE_NAME \\"
echo "  --targets \"Id=1,Arn=arn:aws:lambda:$REGION:\$(aws sts get-caller-identity --query Account --output text):function:${PROJECT_NAME}-historical-backfill\" \\"
echo "  --region $REGION"
echo ""






