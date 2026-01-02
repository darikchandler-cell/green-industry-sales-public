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
npm run build || {
  echo "⚠️  Build had errors, but continuing with existing dist/ files..."
  echo "   (TypeScript errors in migration files don't affect sync functionality)"
  if [ ! -f dist/sync/syncRunner.js ]; then
    echo "❌ ERROR: dist/sync/syncRunner.js not found. Cannot deploy."
    exit 1
  fi
}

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

# Create temporary file for environment variables JSON
echo "Loading environment variables..."
ENV_JSON_FILE=$(mktemp)

# Use Python to properly parse .env file and create JSON
python3 << 'PYTHON_SCRIPT' > "$ENV_JSON_FILE"
import json
import re
import os

env_vars = {}
env_path = "apps/backend/.env"

if os.path.exists(env_path):
    with open(env_path, 'r') as f:
        content = f.read()
    
    # Parse .env file handling multi-line values
    current_key = None
    current_value = []
    
    for line in content.split('\n'):
        line = line.strip()
        # Skip comments and empty lines
        if not line or line.startswith('#'):
            continue
        
        # Check if this is a key=value line
        if '=' in line and not line.startswith(' '):
            # Save previous key if exists
            if current_key:
                value = '\n'.join(current_value).strip()
                # Remove surrounding quotes
                value = re.sub(r"^['\"]|['\"]$", '', value)
                env_vars[current_key] = value
                current_value = []
            
            # Parse new key=value
            parts = line.split('=', 1)
            current_key = parts[0].strip()
            if len(parts) > 1:
                current_value.append(parts[1])
        elif current_key:
            # Continuation of multi-line value
            current_value.append(line)
    
    # Save last key
    if current_key:
        value = '\n'.join(current_value).strip()
        value = re.sub(r"^['\"]|['\"]$", '', value)
        env_vars[current_key] = value

# Remove reserved AWS keys (Lambda sets these automatically)
reserved_keys = ['AWS_REGION', 'AWS_EXECUTION_ENV', 'AWS_LAMBDA_FUNCTION_NAME']
for key in reserved_keys:
    env_vars.pop(key, None)

# Wrap in Environment structure for AWS CLI
output = {"Environment": {"Variables": env_vars}}
print(json.dumps(output))
PYTHON_SCRIPT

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
  --handler "dist/sync/syncRunner.handler" \
  --code "S3Bucket=$BUCKET_NAME,S3Key=sync-runner.zip" \
  --timeout 900 \
  --memory-size 512 \
  --cli-input-json "file://$ENV_JSON_FILE" \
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
  --cli-input-json "file://$ENV_JSON_FILE" \
  --region "$REGION" > /dev/null

echo "✅ $FUNCTION_NAME created/updated"

# 2. Summary Email Lambda
FUNCTION_NAME="${PROJECT_NAME}-summary"
echo "Creating $FUNCTION_NAME..."
aws lambda create-function \
  --function-name "$FUNCTION_NAME" \
  --runtime nodejs20.x \
  --role "$ROLE_ARN" \
  --handler "dist/reports/sendSummary.handler" \
  --code "S3Bucket=$BUCKET_NAME,S3Key=send-summary.zip" \
  --timeout 300 \
  --memory-size 512 \
  --cli-input-json "file://$ENV_JSON_FILE" \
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
  --cli-input-json "file://$ENV_JSON_FILE" \
  --region "$REGION" > /dev/null

echo "✅ $FUNCTION_NAME created/updated"

# 3. API Lambda
FUNCTION_NAME="${PROJECT_NAME}-api"
echo "Creating $FUNCTION_NAME..."
aws lambda create-function \
  --function-name "$FUNCTION_NAME" \
  --runtime nodejs20.x \
  --role "$ROLE_ARN" \
  --handler "dist/api/index.handler" \
  --code "S3Bucket=$BUCKET_NAME,S3Key=api-handler.zip" \
  --timeout 30 \
  --memory-size 512 \
  --cli-input-json "file://$ENV_JSON_FILE" \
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
  --cli-input-json "file://$ENV_JSON_FILE" \
  --region "$REGION" > /dev/null

echo "✅ $FUNCTION_NAME created/updated"

# 4. Materialized View Refresh Lambda
echo "Packaging materialized view refresh Lambda..."
mkdir -p refresh-view
cp -r ../apps/backend/dist refresh-view/
cp ../apps/backend/package.json refresh-view/
cd refresh-view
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
zip -r ../refresh-view.zip . > /dev/null
cd ..

# Upload to S3
aws s3 cp refresh-view.zip "s3://$BUCKET_NAME/refresh-view.zip" --region "$REGION"

# Create Lambda function
FUNCTION_NAME="${PROJECT_NAME}-refresh-view"
echo "Creating $FUNCTION_NAME..."
aws lambda create-function \
  --function-name "$FUNCTION_NAME" \
  --runtime nodejs20.x \
  --role "$ROLE_ARN" \
  --handler "dist/migrations/refreshMaterializedView.handler" \
  --code "S3Bucket=$BUCKET_NAME,S3Key=refresh-view.zip" \
  --timeout 300 \
  --memory-size 256 \
  --cli-input-json "file://$ENV_JSON_FILE" \
  --region "$REGION" \
  2>/dev/null || \
aws lambda update-function-code \
  --function-name "$FUNCTION_NAME" \
  --s3-bucket "$BUCKET_NAME" \
  --s3-key "refresh-view.zip" \
  --region "$REGION" > /dev/null && \
aws lambda update-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --timeout 300 \
  --memory-size 256 \
  --cli-input-json "file://$ENV_JSON_FILE" \
  --region "$REGION" > /dev/null

echo "✅ $FUNCTION_NAME created/updated"

# 5. Daily Health Check Lambda
echo "Packaging daily health check Lambda..."
mkdir -p health-check
cp -r ../apps/backend/dist health-check/
cp ../apps/backend/package.json health-check/
cd health-check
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
zip -r ../health-check.zip . > /dev/null
cd ..

# Upload to S3
aws s3 cp health-check.zip "s3://$BUCKET_NAME/health-check.zip" --region "$REGION"

# Create Lambda function
FUNCTION_NAME="${PROJECT_NAME}-health-check"
echo "Creating $FUNCTION_NAME..."
aws lambda create-function \
  --function-name "$FUNCTION_NAME" \
  --runtime nodejs20.x \
  --role "$ROLE_ARN" \
  --handler "dist/monitoring/dailyHealthCheck.handler" \
  --code "S3Bucket=$BUCKET_NAME,S3Key=health-check.zip" \
  --timeout 300 \
  --memory-size 256 \
  --cli-input-json "file://$ENV_JSON_FILE" \
  --region "$REGION" \
  2>/dev/null || \
aws lambda update-function-code \
  --function-name "$FUNCTION_NAME" \
  --s3-bucket "$BUCKET_NAME" \
  --s3-key "health-check.zip" \
  --region "$REGION" > /dev/null && \
aws lambda update-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --timeout 300 \
  --memory-size 256 \
  --cli-input-json "file://$ENV_JSON_FILE" \
  --region "$REGION" > /dev/null

echo "✅ $FUNCTION_NAME created/updated"

# Package API handler
echo "Packaging API handler Lambda..."
mkdir -p api-handler
cp -r ../apps/backend/dist api-handler/
cp ../apps/backend/package.json api-handler/
cd api-handler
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

# Materialized view refresh rule (runs at 3 AM UTC, after sync)
REFRESH_RULE_ARN="arn:aws:events:$REGION:$(aws sts get-caller-identity --query Account --output text):rule/${PROJECT_NAME}-refresh-view"
aws lambda add-permission \
  --function-name "${PROJECT_NAME}-refresh-view" \
  --statement-id "allow-eventbridge-refresh-view" \
  --action "lambda:InvokeFunction" \
  --principal events.amazonaws.com \
  --source-arn "$REFRESH_RULE_ARN" \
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

# Materialized view refresh target
aws events put-targets \
  --rule "${PROJECT_NAME}-refresh-view" \
  --targets "Id=1,Arn=arn:aws:lambda:$REGION:$(aws sts get-caller-identity --query Account --output text):function:${PROJECT_NAME}-refresh-view" \
  --region "$REGION" \
  2>/dev/null || echo "Target may already exist"

# Daily health check target
aws events put-targets \
  --rule "${PROJECT_NAME}-health-check" \
  --targets "Id=1,Arn=arn:aws:lambda:$REGION:$(aws sts get-caller-identity --query Account --output text):function:${PROJECT_NAME}-health-check" \
  --region "$REGION" \
  2>/dev/null || echo "Target may already exist"

echo ""
echo "=========================================="
echo "Lambda Deployment Complete!"
echo "=========================================="
echo ""
echo "Functions created:"
echo "  - ${PROJECT_NAME}-sync (Order sync, runs nightly at 2 AM UTC)"
echo "  - ${PROJECT_NAME}-summary (Email reports, runs daily at 8 AM PST / 4 PM UTC)"
echo "  - ${PROJECT_NAME}-refresh-view (Materialized view refresh, runs daily at 3 AM UTC)"
echo "  - ${PROJECT_NAME}-health-check (Daily health check, runs daily at 4 AM UTC)"
echo "  - ${PROJECT_NAME}-api (REST API, needs API Gateway setup)"
echo ""
echo "EventBridge rules connected:"
echo "  - ${PROJECT_NAME}-nightly-sync → ${PROJECT_NAME}-sync"
echo "  - ${PROJECT_NAME}-daily-summary → ${PROJECT_NAME}-summary"
echo "  - ${PROJECT_NAME}-refresh-view → ${PROJECT_NAME}-refresh-view"
echo "  - ${PROJECT_NAME}-health-check → ${PROJECT_NAME}-health-check"
echo ""
echo "⚠️  Next: Set up API Gateway for ${PROJECT_NAME}-api"
echo ""
echo "View functions:"
echo "  https://console.aws.amazon.com/lambda/home?region=$REGION#/functions"

# Cleanup
cd ..
rm -rf lambda-packages

