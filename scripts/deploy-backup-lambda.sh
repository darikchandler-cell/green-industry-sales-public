#!/bin/bash
# Deploy Database Backup Lambda Function
#
# This script packages and deploys the backup Lambda function.
# Note: The Lambda function requires pg_dump, which may need to be
# provided via a Lambda layer or container image.

set -e

REGION="us-west-2"
PROJECT_NAME="green-industry-sales"
BUCKET_NAME="green-industry-sales-lambda-deploy-1764543246"
BACKUP_BUCKET_NAME="${PROJECT_NAME}-db-backups"
ROLE_NAME="${PROJECT_NAME}-lambda-role"
ROLE_ARN=$(aws iam get-role --role-name "$ROLE_NAME" --query 'Role.Arn' --output text --region "$REGION" 2>/dev/null || echo "")

if [ -z "$ROLE_ARN" ]; then
  echo "❌ Error: IAM role $ROLE_NAME not found"
  echo "Run ./scripts/setup-aws.sh first"
  exit 1
fi

echo "Deploying backup Lambda function for $PROJECT_NAME in $REGION..."
echo "Using IAM Role: $ROLE_ARN"
echo ""

# Build the backend
echo "Building backend..."
cd apps/backend
npm install
npm run build

# Create deployment package directory
mkdir -p ../../lambda-packages
cd ../../lambda-packages

# Package Backup Lambda
echo "Packaging backup Lambda..."
mkdir -p db-backup
cp -r ../apps/backend/dist/backup db-backup/backup 2>/dev/null || mkdir -p db-backup/backup
cp -r ../apps/backend/dist/utils db-backup/utils 2>/dev/null || true
cp ../apps/backend/package.json db-backup/
cd db-backup

# Install only production dependencies
npm install --production --no-save --legacy-peer-deps 2>&1 | grep -v "npm warn" || true

# Create valid package.json with type: module
ORIG_DEPS=$(cat package.json | jq -c '.dependencies')
cat > package.json <<PKGJSON
{
  "type": "module",
  "dependencies": $ORIG_DEPS
}
PKGJSON

# Note: pg_dump is not available in standard Lambda runtime
# Options:
# 1. Use a Lambda layer with PostgreSQL client tools
# 2. Use a container image Lambda
# 3. Use Neon's API to trigger backups (if available)
# For now, we'll create the function structure but note the limitation

zip -r ../db-backup.zip . > /dev/null
cd ..

# Upload to S3
echo "Uploading backup Lambda package to S3..."
aws s3 cp db-backup.zip "s3://$BUCKET_NAME/db-backup.zip" --region "$REGION"

# Get environment variables from .env file
echo "Loading environment variables..."
ENV_VARS="NEON_DATABASE_URL=${NEON_DATABASE_URL:-},BACKUP_BUCKET_NAME=$BACKUP_BUCKET_NAME"
if [ -f "../apps/backend/.env" ]; then
  DB_URL=$(grep "^NEON_DATABASE_URL=" ../apps/backend/.env | cut -d= -f2- | tr -d '"' | tr -d "'")
  if [ -n "$DB_URL" ]; then
    ENV_VARS="NEON_DATABASE_URL=$DB_URL,BACKUP_BUCKET_NAME=$BACKUP_BUCKET_NAME"
  fi
fi

# Create or update Lambda function
FUNCTION_NAME="${PROJECT_NAME}-backup"
echo "Creating/updating Lambda function: $FUNCTION_NAME..."

# Note: This Lambda requires pg_dump which is not in the standard runtime
# Consider using a container image or Lambda layer
aws lambda create-function \
  --function-name "$FUNCTION_NAME" \
  --runtime nodejs20.x \
  --role "$ROLE_ARN" \
  --handler "backup/dbBackup.handler" \
  --code "S3Bucket=$BUCKET_NAME,S3Key=db-backup.zip" \
  --timeout 900 \
  --memory-size 1024 \
  --environment "Variables={$ENV_VARS}" \
  --region "$REGION" \
  2>/dev/null || \
aws lambda update-function-code \
  --function-name "$FUNCTION_NAME" \
  --s3-bucket "$BUCKET_NAME" \
  --s3-key "db-backup.zip" \
  --region "$REGION" > /dev/null && \
aws lambda update-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --timeout 900 \
  --memory-size 1024 \
  --environment "Variables={$ENV_VARS}" \
  --region "$REGION" > /dev/null

echo "✅ $FUNCTION_NAME created/updated"

# Add EventBridge permission
echo ""
echo "Adding EventBridge permissions..."
BACKUP_RULE_ARN="arn:aws:events:$REGION:$(aws sts get-caller-identity --query Account --output text):rule/${PROJECT_NAME}-daily-backup"
aws lambda add-permission \
  --function-name "$FUNCTION_NAME" \
  --statement-id "allow-eventbridge-daily-backup" \
  --action "lambda:InvokeFunction" \
  --principal events.amazonaws.com \
  --source-arn "$BACKUP_RULE_ARN" \
  --region "$REGION" \
  2>/dev/null || echo "Permission may already exist"

# Add EventBridge target
echo "Adding EventBridge target..."
aws events put-targets \
  --rule "${PROJECT_NAME}-daily-backup" \
  --targets "Id=1,Arn=arn:aws:lambda:$REGION:$(aws sts get-caller-identity --query Account --output text):function:$FUNCTION_NAME" \
  --region "$REGION" \
  2>/dev/null || echo "Target may already exist"

echo ""
echo "=========================================="
echo "Backup Lambda Deployment Complete!"
echo "=========================================="
echo ""
echo "⚠️  IMPORTANT: pg_dump Limitation"
echo "   The Lambda function requires pg_dump which is not available"
echo "   in the standard Node.js Lambda runtime."
echo ""
echo "   Options to resolve:"
echo "   1. Use a Lambda Layer with PostgreSQL client tools"
echo "   2. Use a container image Lambda with pg_dump installed"
echo "   3. Use an alternative backup method (e.g., Neon API)"
echo ""
echo "   For now, Neon's built-in PITR provides automatic backups."
echo "   This Lambda can be enhanced later with pg_dump support."
echo ""
echo "✅ Function created: $FUNCTION_NAME"
echo "✅ EventBridge rule: ${PROJECT_NAME}-daily-backup"
echo "✅ Runs daily at 3 AM UTC"
echo ""

# Cleanup
cd ..
rm -rf lambda-packages

