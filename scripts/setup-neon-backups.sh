#!/bin/bash
# Setup Neon Database Backups
# 
# This script configures:
# 1. Point-in-Time Recovery (PITR) settings in Neon
# 2. Creates S3 bucket for backup storage
# 3. Sets up IAM permissions for backup Lambda
# 4. Creates EventBridge rule for daily backups

set -e

REGION="us-west-2"
PROJECT_NAME="green-industry-sales"
BACKUP_BUCKET_NAME="${PROJECT_NAME}-db-backups"

echo "Setting up Neon database backups..."
echo ""

# Check if neonctl is installed
if ! command -v neonctl &> /dev/null; then
  echo "❌ Error: neonctl is not installed"
  echo "Install it with: npm install -g neonctl or brew install neonctl"
  exit 1
fi

# Get Neon project ID
echo "Getting Neon project information..."
if [ -z "$NEON_PROJECT_ID" ]; then
  echo "⚠️  NEON_PROJECT_ID not set. Attempting to find project..."
  PROJECT_LIST=$(neonctl projects list --output json 2>/dev/null || echo "[]")
  PROJECT_COUNT=$(echo "$PROJECT_LIST" | jq '.projects | length')
  
  if [ "$PROJECT_COUNT" -eq 0 ]; then
    echo "❌ No Neon projects found. Please create a project first or set NEON_PROJECT_ID"
    exit 1
  elif [ "$PROJECT_COUNT" -eq 1 ]; then
    NEON_PROJECT_ID=$(echo "$PROJECT_LIST" | jq -r '.projects[0].id')
    echo "✅ Found project: $NEON_PROJECT_ID"
  else
    echo "Multiple projects found. Please set NEON_PROJECT_ID environment variable."
    echo "$PROJECT_LIST" | jq -r '.projects[] | "  - \(.id): \(.name)"'
    exit 1
  fi
fi

echo "Using Neon project: $NEON_PROJECT_ID"
echo ""

# Note: Neon PITR is automatically enabled based on plan
# Free tier: 7 days, Paid plans: up to 30 days
echo "📋 Neon Point-in-Time Recovery (PITR) Information:"
echo "   - PITR is automatically enabled in Neon"
echo "   - Retention: 7 days (Free) or up to 30 days (Paid plans)"
echo "   - To restore: Use Neon Console or neonctl branches restore"
echo ""

# Create S3 bucket for backups
echo "Creating S3 bucket for database backups..."
if aws s3 ls "s3://$BACKUP_BUCKET_NAME" 2>&1 | grep -q 'NoSuchBucket'; then
  aws s3 mb "s3://$BACKUP_BUCKET_NAME" --region "$REGION"
  echo "✅ Created S3 bucket: $BACKUP_BUCKET_NAME"
else
  echo "✅ S3 bucket already exists: $BACKUP_BUCKET_NAME"
fi

# Enable versioning on backup bucket
echo "Enabling versioning on backup bucket..."
aws s3api put-bucket-versioning \
  --bucket "$BACKUP_BUCKET_NAME" \
  --versioning-configuration Status=Enabled \
  --region "$REGION" 2>/dev/null || echo "Versioning may already be enabled"

# Set lifecycle policy to delete old backups (keep 7 days)
echo "Setting lifecycle policy (7 day retention)..."
cat > /tmp/lifecycle-policy.json <<EOF
{
  "Rules": [
    {
      "Id": "DeleteOldBackups",
      "Status": "Enabled",
      "Expiration": {
        "Days": 7
      },
      "Filter": {
        "Prefix": "daily/"
      }
    }
  ]
}
EOF

aws s3api put-bucket-lifecycle-configuration \
  --bucket "$BACKUP_BUCKET_NAME" \
  --lifecycle-configuration file:///tmp/lifecycle-policy.json \
  --region "$REGION" 2>/dev/null || echo "Lifecycle policy may already be set"

# Update IAM policy to include backup bucket permissions
echo "Updating IAM policy for backup bucket access..."
ROLE_NAME="${PROJECT_NAME}-lambda-role"

# Get existing policy
POLICY_NAME="${PROJECT_NAME}-lambda-policy"
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
POLICY_ARN="arn:aws:iam::${ACCOUNT_ID}:policy/${POLICY_NAME}"

# Create updated policy with backup bucket permissions
cat > /tmp/lambda-policy-backup.json <<EOF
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
      "Resource": "arn:aws:s3:::${PROJECT_NAME}-lambda-deploy-*/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:ListBucket"
      ],
      "Resource": [
        "arn:aws:s3:::$BACKUP_BUCKET_NAME",
        "arn:aws:s3:::$BACKUP_BUCKET_NAME/*"
      ]
    },
    {
      "Effect": "Allow",
      "Action": [
        "secretsmanager:GetSecretValue",
        "secretsmanager:DescribeSecret"
      ],
      "Resource": "*"
    }
  ]
}
EOF

# Update the policy
aws iam create-policy-version \
  --policy-arn "$POLICY_ARN" \
  --policy-document file:///tmp/lambda-policy-backup.json \
  --set-as-default \
  --region "$REGION" 2>/dev/null || echo "Policy update may have failed (check manually)"

# Create EventBridge rule for daily backups (runs at 3 AM UTC)
BACKUP_RULE_NAME="${PROJECT_NAME}-daily-backup"
echo "Creating EventBridge rule for daily backups..."
aws events put-rule \
  --name "$BACKUP_RULE_NAME" \
  --schedule-expression "cron(0 3 * * ? *)" \
  --state ENABLED \
  --description "Daily database backup for $PROJECT_NAME" \
  --region "$REGION" 2>/dev/null || echo "Rule may already exist"

echo ""
echo "=========================================="
echo "Neon Backup Setup Complete!"
echo "=========================================="
echo ""
echo "✅ Configured resources:"
echo "   - S3 Backup Bucket: $BACKUP_BUCKET_NAME (region: $REGION)"
echo "   - Lifecycle Policy: 7 day retention"
echo "   - EventBridge Rule: $BACKUP_RULE_NAME (runs daily at 3 AM UTC)"
echo ""
echo "📋 Next Steps:"
echo "   1. Deploy the backup Lambda function:"
echo "      ./scripts/deploy-backup-lambda.sh"
echo ""
echo "   2. Verify PITR settings in Neon Console:"
echo "      https://console.neon.tech/app/projects/$NEON_PROJECT_ID"
echo ""
echo "   3. Test backup manually:"
echo "      aws lambda invoke --function-name ${PROJECT_NAME}-backup response.json"
echo ""
echo "📚 Backup Strategy:"
echo "   - Neon PITR: Automatic (7-30 days depending on plan)"
echo "   - Daily pg_dump: Stored in S3 us-west-2 (7 day retention)"
echo "   - To restore from PITR: Use Neon Console or neonctl"
echo "   - To restore from S3: Download backup and restore with psql"
echo ""

# Cleanup
rm -f /tmp/lifecycle-policy.json /tmp/lambda-policy-backup.json

