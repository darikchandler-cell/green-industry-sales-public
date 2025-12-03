#!/bin/bash
# Update IAM Policy to Add CloudWatch PutMetricData Permission

set -e

REGION="us-west-2"
PROJECT_NAME="green-industry-sales"
POLICY_NAME="${PROJECT_NAME}-lambda-policy"

echo "Updating IAM policy to add CloudWatch PutMetricData permission..."

# Get account ID
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
POLICY_ARN="arn:aws:iam::${ACCOUNT_ID}:policy/${POLICY_NAME}"

# Get current policy version
CURRENT_POLICY=$(aws iam get-policy-version \
  --policy-arn "$POLICY_ARN" \
  --version-id $(aws iam get-policy --policy-arn "$POLICY_ARN" --query 'Policy.DefaultVersionId' --output text) \
  --query 'PolicyVersion.Document' \
  --output json)

# Check if CloudWatch permission already exists
if echo "$CURRENT_POLICY" | grep -q "cloudwatch:PutMetricData"; then
  echo "✅ CloudWatch PutMetricData permission already exists in policy"
  exit 0
fi

# Get S3 bucket name from the policy (it's in the resource)
BUCKET_NAME=$(echo "$CURRENT_POLICY" | grep -oP 'arn:aws:s3:::([^"]+)' | head -1 | cut -d: -f5 || echo "")

# Create updated policy with CloudWatch permission
cat > /tmp/updated-lambda-policy.json <<EOF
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

# Create new policy version
aws iam create-policy-version \
  --policy-arn "$POLICY_ARN" \
  --policy-document file:///tmp/updated-lambda-policy.json \
  --set-as-default

echo "✅ IAM policy updated with CloudWatch PutMetricData permission"
echo ""
echo "Note: Old policy versions will be automatically deleted if you have more than 5 versions."
echo "To view the policy:"
echo "  aws iam get-policy --policy-arn $POLICY_ARN"

# Cleanup
rm -f /tmp/updated-lambda-policy.json

