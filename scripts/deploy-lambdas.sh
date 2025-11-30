#!/bin/bash
# Deploy Lambda Functions for Green Industry Sales

set -e

REGION="us-west-2"
PROJECT_NAME="green-industry-sales"
BUCKET_NAME="green-industry-sales-lambda-deploy-1764543246"
ROLE_NAME="${PROJECT_NAME}-lambda-role"
ROLE_ARN=$(aws iam get-role --role-name "$ROLE_NAME" --query 'Role.Arn' --output text --region "$REGION")

echo "Deploying Lambda functions for $PROJECT_NAME in $REGION..."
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

# Package 1: Order Sync Lambda
echo "Packaging order sync Lambda..."
mkdir -p sync-runner
cp -r ../apps/backend/dist sync-runner/
cp ../apps/backend/package.json sync-runner/
cd sync-runner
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
zip -r ../sync-runner.zip . > /dev/null
cd ..

# Package 2: Summary Email Lambda
echo "Packaging summary email Lambda..."
mkdir -p send-summary
cp -r ../apps/backend/dist send-summary/
cp ../apps/backend/package.json send-summary/
cd send-summary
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
zip -r ../send-summary.zip . > /dev/null
cd ..

# Package 3: API Handler Lambda
echo "Packaging API handler Lambda..."
mkdir -p api-handler
cp -r ../apps/backend/dist api-handler/
cp ../apps/backend/package.json api-handler/
cd api-handler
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
zip -r ../api-handler.zip . > /dev/null
cd ..

# Upload to S3
echo "Uploading packages to S3..."
aws s3 cp sync-runner.zip "s3://$BUCKET_NAME/sync-runner.zip" --region "$REGION"
aws s3 cp send-summary.zip "s3://$BUCKET_NAME/send-summary.zip" --region "$REGION"
aws s3 cp api-handler.zip "s3://$BUCKET_NAME/api-handler.zip" --region "$REGION"

# Get environment variables from .env file
echo "Loading environment variables..."
ENV_VARS=""
if [ -f "../apps/backend/.env" ]; then
  while IFS='=' read -r key value; do
    # Skip comments and empty lines
    [[ "$key" =~ ^#.*$ ]] && continue
    [[ -z "$key" ]] && continue
    
    # Remove quotes from value
    value=$(echo "$value" | sed "s/^'//; s/'$//")
    
    if [ -n "$ENV_VARS" ]; then
      ENV_VARS="$ENV_VARS,"
    fi
    ENV_VARS="$ENV_VARS$key=$value"
  done < <(grep -v '^#' ../apps/backend/.env | grep '=')
fi

# Create or update Lambda functions
echo ""
echo "Creating/updating Lambda functions..."

# 1. Order Sync Lambda
FUNCTION_NAME="${PROJECT_NAME}-sync"
echo "Creating $FUNCTION_NAME..."
aws lambda create-function \
  --function-name "$FUNCTION_NAME" \
  --runtime nodejs20.x \
  --role "$ROLE_ARN" \
  --handler "sync/syncRunner.handler" \
  --code "S3Bucket=$BUCKET_NAME,S3Key=sync-runner.zip" \
  --timeout 900 \
  --memory-size 512 \
  --environment "Variables={$ENV_VARS}" \
  --region "$REGION" \
  2>/dev/null || \
aws lambda update-function-code \
  --function-name "$FUNCTION_NAME" \
  --s3-bucket "$BUCKET_NAME" \
  --s3-key "sync-runner.zip" \
  --region "$REGION" > /dev/null && \
aws lambda update-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --timeout 900 \
  --memory-size 512 \
  --environment "Variables={$ENV_VARS}" \
  --region "$REGION" > /dev/null

echo "✅ $FUNCTION_NAME created/updated"

# 2. Summary Email Lambda
FUNCTION_NAME="${PROJECT_NAME}-summary"
echo "Creating $FUNCTION_NAME..."
aws lambda create-function \
  --function-name "$FUNCTION_NAME" \
  --runtime nodejs20.x \
  --role "$ROLE_ARN" \
  --handler "reports/sendSummary.handler" \
  --code "S3Bucket=$BUCKET_NAME,S3Key=send-summary.zip" \
  --timeout 300 \
  --memory-size 512 \
  --environment "Variables={$ENV_VARS}" \
  --region "$REGION" \
  2>/dev/null || \
aws lambda update-function-code \
  --function-name "$FUNCTION_NAME" \
  --s3-bucket "$BUCKET_NAME" \
  --s3-key "send-summary.zip" \
  --region "$REGION" > /dev/null && \
aws lambda update-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --timeout 300 \
  --memory-size 512 \
  --environment "Variables={$ENV_VARS}" \
  --region "$REGION" > /dev/null

echo "✅ $FUNCTION_NAME created/updated"

# 3. API Lambda
FUNCTION_NAME="${PROJECT_NAME}-api"
echo "Creating $FUNCTION_NAME..."
aws lambda create-function \
  --function-name "$FUNCTION_NAME" \
  --runtime nodejs20.x \
  --role "$ROLE_ARN" \
  --handler "api/index.handler" \
  --code "S3Bucket=$BUCKET_NAME,S3Key=api-handler.zip" \
  --timeout 30 \
  --memory-size 512 \
  --environment "Variables={$ENV_VARS}" \
  --region "$REGION" \
  2>/dev/null || \
aws lambda update-function-code \
  --function-name "$FUNCTION_NAME" \
  --s3-bucket "$BUCKET_NAME" \
  --s3-key "api-handler.zip" \
  --region "$REGION" > /dev/null && \
aws lambda update-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --timeout 30 \
  --memory-size 512 \
  --environment "Variables={$ENV_VARS}" \
  --region "$REGION" > /dev/null

echo "✅ $FUNCTION_NAME created/updated"

# Package API handler
echo "Packaging API handler Lambda..."
mkdir -p api-handler
cp -r ../apps/backend/dist api-handler/
cp ../apps/backend/package.json api-handler/
cd api-handler
npm install --production --no-save --legacy-peer-deps
cat > package.json <<PKGJSON
{
  "type": "module",
  "dependencies": $(cat package.json | jq '.dependencies')
}
PKGJSON
zip -r ../api-handler.zip . > /dev/null
cd ..

# Upload API handler
aws s3 cp api-handler.zip "s3://$BUCKET_NAME/api-handler.zip" --region "$REGION"

# Add EventBridge permissions
echo ""
echo "Adding EventBridge permissions..."

# Nightly sync rule
SYNC_RULE_ARN="arn:aws:events:$REGION:$(aws sts get-caller-identity --query Account --output text):rule/${PROJECT_NAME}-nightly-sync"
aws lambda add-permission \
  --function-name "${PROJECT_NAME}-sync" \
  --statement-id "allow-eventbridge-nightly-sync" \
  --action "lambda:InvokeFunction" \
  --principal events.amazonaws.com \
  --source-arn "$SYNC_RULE_ARN" \
  --region "$REGION" \
  2>/dev/null || echo "Permission may already exist"

# Daily summary rule
SUMMARY_RULE_ARN="arn:aws:events:$REGION:$(aws sts get-caller-identity --query Account --output text):rule/${PROJECT_NAME}-daily-summary"
aws lambda add-permission \
  --function-name "${PROJECT_NAME}-summary" \
  --statement-id "allow-eventbridge-daily-summary" \
  --action "lambda:InvokeFunction" \
  --principal events.amazonaws.com \
  --source-arn "$SUMMARY_RULE_ARN" \
  --region "$REGION" \
  2>/dev/null || echo "Permission may already exist"

# Add EventBridge targets
echo ""
echo "Adding EventBridge targets..."

# Nightly sync target
aws events put-targets \
  --rule "${PROJECT_NAME}-nightly-sync" \
  --targets "Id=1,Arn=arn:aws:lambda:$REGION:$(aws sts get-caller-identity --query Account --output text):function:${PROJECT_NAME}-sync" \
  --region "$REGION" \
  2>/dev/null || echo "Target may already exist"

# Daily summary target
aws events put-targets \
  --rule "${PROJECT_NAME}-daily-summary" \
  --targets "Id=1,Arn=arn:aws:lambda:$REGION:$(aws sts get-caller-identity --query Account --output text):function:${PROJECT_NAME}-summary" \
  --region "$REGION" \
  2>/dev/null || echo "Target may already exist"

echo ""
echo "=========================================="
echo "Lambda Deployment Complete!"
echo "=========================================="
echo ""
echo "Functions created:"
echo "  - ${PROJECT_NAME}-sync (Order sync, runs nightly at 2 AM UTC)"
echo "  - ${PROJECT_NAME}-summary (Email reports, runs daily at 6 AM UTC)"
echo "  - ${PROJECT_NAME}-api (REST API, needs API Gateway setup)"
echo ""
echo "EventBridge rules connected:"
echo "  - ${PROJECT_NAME}-nightly-sync → ${PROJECT_NAME}-sync"
echo "  - ${PROJECT_NAME}-daily-summary → ${PROJECT_NAME}-summary"
echo ""
echo "⚠️  Next: Set up API Gateway for ${PROJECT_NAME}-api"
echo ""
echo "View functions:"
echo "  https://console.aws.amazon.com/lambda/home?region=$REGION#/functions"

# Cleanup
cd ..
rm -rf lambda-packages

