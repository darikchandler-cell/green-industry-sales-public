#!/bin/bash
# Set up API Gateway for Green Industry Sales API

set -e

REGION="us-west-2"
PROJECT_NAME="green-industry-sales"
API_NAME="${PROJECT_NAME}-api"
LAMBDA_FUNCTION="${PROJECT_NAME}-api"

echo "Setting up API Gateway for $API_NAME..."

# Get Lambda function ARN
LAMBDA_ARN=$(aws lambda get-function \
  --function-name "$LAMBDA_FUNCTION" \
  --region "$REGION" \
  --query 'Configuration.FunctionArn' \
  --output text)

echo "Lambda ARN: $LAMBDA_ARN"

# Create REST API
echo "Creating REST API..."
API_ID=$(aws apigateway create-rest-api \
  --name "$API_NAME" \
  --description "Green Industry Sales REST API" \
  --endpoint-configuration types=REGIONAL \
  --region "$REGION" \
  --query 'id' \
  --output text)

echo "API ID: $API_ID"

# Get root resource ID
ROOT_RESOURCE_ID=$(aws apigateway get-resources \
  --rest-api-id "$API_ID" \
  --region "$REGION" \
  --query 'items[0].id' \
  --output text)

# Create proxy resource
echo "Creating proxy resource..."
PROXY_RESOURCE_ID=$(aws apigateway create-resource \
  --rest-api-id "$API_ID" \
  --parent-id "$ROOT_RESOURCE_ID" \
  --path-part "{proxy+}" \
  --region "$REGION" \
  --query 'id' \
  --output text)

# Create ANY method on proxy
echo "Creating ANY method..."
aws apigateway put-method \
  --rest-api-id "$API_ID" \
  --resource-id "$PROXY_RESOURCE_ID" \
  --http-method ANY \
  --authorization-type NONE \
  --region "$REGION" > /dev/null

# Create ANY method on root
aws apigateway put-method \
  --rest-api-id "$API_ID" \
  --resource-id "$ROOT_RESOURCE_ID" \
  --http-method ANY \
  --authorization-type NONE \
  --region "$REGION" > /dev/null

# Set up integration for proxy
echo "Setting up Lambda integration..."
aws apigateway put-integration \
  --rest-api-id "$API_ID" \
  --resource-id "$PROXY_RESOURCE_ID" \
  --http-method ANY \
  --type AWS_PROXY \
  --integration-http-method POST \
  --uri "arn:aws:apigateway:$REGION:lambda:path/2015-03-31/functions/$LAMBDA_ARN/invocations" \
  --region "$REGION" > /dev/null

# Set up integration for root
aws apigateway put-integration \
  --rest-api-id "$API_ID" \
  --resource-id "$ROOT_RESOURCE_ID" \
  --http-method ANY \
  --type AWS_PROXY \
  --integration-http-method POST \
  --uri "arn:aws:apigateway:$REGION:lambda:path/2015-03-31/functions/$LAMBDA_ARN/invocations" \
  --region "$REGION" > /dev/null

# Add Lambda permission for API Gateway
echo "Adding Lambda permission..."
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
aws lambda add-permission \
  --function-name "$LAMBDA_FUNCTION" \
  --statement-id "allow-api-gateway" \
  --action "lambda:InvokeFunction" \
  --principal "apigateway.amazonaws.com" \
  --source-arn "arn:aws:execute-api:$REGION:$ACCOUNT_ID:$API_ID/*/*" \
  --region "$REGION" \
  2>/dev/null || echo "Permission may already exist"

# Deploy API
echo "Deploying API..."
aws apigateway create-deployment \
  --rest-api-id "$API_ID" \
  --stage-name "prod" \
  --region "$REGION" > /dev/null

API_URL="https://$API_ID.execute-api.$REGION.amazonaws.com/prod"

echo ""
echo "=========================================="
echo "API Gateway Setup Complete!"
echo "=========================================="
echo ""
echo "API URL: $API_URL"
echo ""
echo "Test endpoints:"
echo "  curl $API_URL/health"
echo "  curl -H 'Authorization: Bearer YOUR_TOKEN' $API_URL/orders"
echo ""
echo "Update frontend .env.local:"
echo "  NEXT_PUBLIC_API_BASE_URL=$API_URL"
echo ""

