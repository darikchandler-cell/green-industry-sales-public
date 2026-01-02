#!/bin/bash
# Setup AWS Resources for Green Industry Sales

set -e

REGION="us-west-2"
PROJECT_NAME="green-industry-sales"
STACK_NAME="green-industry-sales-stack"

echo "Setting up AWS resources for $PROJECT_NAME in region $REGION..."

# Create S3 bucket for Lambda deployment packages
BUCKET_NAME="${PROJECT_NAME}-lambda-deploy-$(date +%s)"
echo "Creating S3 bucket: $BUCKET_NAME"
aws s3 mb "s3://$BUCKET_NAME" --region "$REGION" || echo "Bucket may already exist"

# Create IAM role for Lambda functions
ROLE_NAME="${PROJECT_NAME}-lambda-role"
echo "Creating IAM role: $ROLE_NAME"

# Trust policy for Lambda
cat > /tmp/trust-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "lambda.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF

# Create role
aws iam create-role \
  --role-name "$ROLE_NAME" \
  --assume-role-policy-document file:///tmp/trust-policy.json \
  --region "$REGION" || echo "Role may already exist"

# Attach basic Lambda execution policy
aws iam attach-role-policy \
  --role-name "$ROLE_NAME" \
  --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole \
  --region "$REGION" || echo "Policy may already be attached"

# Create policy for SES, S3, and Secrets Manager
cat > /tmp/lambda-policy.json <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "ses:SendEmail",
        "ses:SendRawEmail"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject"
      ],
      "Resource": "arn:aws:s3:::$BUCKET_NAME/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "secretsmanager:GetSecretValue",
        "secretsmanager:DescribeSecret"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "cloudwatch:PutMetricData"
      ],
      "Resource": "*"
    }
  ]
}
EOF

POLICY_NAME="${PROJECT_NAME}-lambda-policy"
POLICY_ARN=$(aws iam create-policy \
  --policy-name "$POLICY_NAME" \
  --policy-document file:///tmp/lambda-policy.json \
  --region "$REGION" \
  --query 'Policy.Arn' \
  --output text 2>/dev/null || \
  aws iam get-policy --policy-arn "arn:aws:iam::$(aws sts get-caller-identity --query Account --output text):policy/$POLICY_NAME" --query 'Policy.Arn' --output text)

# Attach custom policy to role
aws iam attach-role-policy \
  --role-name "$ROLE_NAME" \
  --policy-arn "$POLICY_ARN" \
  --region "$REGION" || echo "Policy may already be attached"

# Create EventBridge rule for nightly sync (runs at 2 AM UTC daily)
RULE_NAME="${PROJECT_NAME}-nightly-sync"
echo "Creating EventBridge rule: $RULE_NAME"

aws events put-rule \
  --name "$RULE_NAME" \
  --schedule-expression "cron(0 2 * * ? *)" \
  --state ENABLED \
  --description "Nightly order sync for $PROJECT_NAME" \
  --region "$REGION" || echo "Rule may already exist"

# Create EventBridge rule for daily summary email (runs at 8 AM PST / 4 PM UTC daily)
SUMMARY_RULE_NAME="${PROJECT_NAME}-daily-summary"
echo "Creating EventBridge rule: $SUMMARY_RULE_NAME"

aws events put-rule \
  --name "$SUMMARY_RULE_NAME" \
  --schedule-expression "cron(0 16 * * ? *)" \
  --state ENABLED \
  --description "Daily summary email for $PROJECT_NAME - runs at 8 AM PST (4 PM UTC), sends reports based on day of week/month" \
  --region "$REGION" || echo "Rule may already exist"

# Create EventBridge rule for materialized view refresh (runs at 3 AM UTC daily, after sync)
REFRESH_RULE_NAME="${PROJECT_NAME}-refresh-view"
echo "Creating EventBridge rule: $REFRESH_RULE_NAME"

aws events put-rule \
  --name "$REFRESH_RULE_NAME" \
  --schedule-expression "cron(0 3 * * ? *)" \
  --state ENABLED \
  --description "Daily materialized view refresh for $PROJECT_NAME" \
  --region "$REGION" || echo "Rule may already exist"

# Create EventBridge rule for weekly resilient backfill (runs Sunday at 3 AM UTC / Saturday 7 PM PST)
BACKFILL_RULE_NAME="${PROJECT_NAME}-weekly-backfill"
echo "Creating EventBridge rule: $BACKFILL_RULE_NAME"

aws events put-rule \
  --name "$BACKFILL_RULE_NAME" \
  --schedule-expression "cron(0 3 ? * SUN *)" \
  --state ENABLED \
  --description "Weekly resilient historical backfill for $PROJECT_NAME - runs Sunday at 3 AM UTC (Saturday 7 PM PST), syncs last month of orders for stores that need it" \
  --region "$REGION" || echo "Rule may already exist"

# Create EventBridge rule for daily health check (runs at 4 AM UTC, after sync completes)
HEALTH_RULE_NAME="${PROJECT_NAME}-health-check"
echo "Creating EventBridge rule: $HEALTH_RULE_NAME"

aws events put-rule \
  --name "$HEALTH_RULE_NAME" \
  --schedule-expression "cron(0 4 * * ? *)" \
  --state ENABLED \
  --description "Daily sync health check for $PROJECT_NAME - runs at 4 AM UTC (after sync at 2 AM), verifies sync ran and alerts on issues" \
  --region "$REGION" || echo "Rule may already exist"

echo ""
echo "=========================================="
echo "AWS Resources Setup Complete!"
echo "=========================================="
echo ""
echo "Created resources:"
echo "  - S3 Bucket: $BUCKET_NAME"
echo "  - IAM Role: $ROLE_NAME"
echo "  - IAM Policy: $POLICY_NAME"
echo "  - EventBridge Rule (nightly sync): $RULE_NAME"
echo "  - EventBridge Rule (daily summary): $SUMMARY_RULE_NAME"
echo "  - EventBridge Rule (view refresh): $REFRESH_RULE_NAME"
echo "  - EventBridge Rule (health check): $HEALTH_RULE_NAME"
echo ""
echo "Next steps:"
echo "1. Deploy Lambda functions (see README for deployment instructions)"
echo "2. Add EventBridge targets to trigger Lambda functions"
echo "3. Configure SES email domain/addresses"
echo ""

# Cleanup temp files
rm -f /tmp/trust-policy.json /tmp/lambda-policy.json

