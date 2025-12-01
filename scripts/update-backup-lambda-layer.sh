#!/bin/bash
# Update Backup Lambda Function to Use PostgreSQL Layer
#
# This script updates the backup Lambda function to use the PostgreSQL
# client tools Lambda Layer, enabling pg_dump to work.

set -e

REGION="us-west-2"
PROJECT_NAME="green-industry-sales"
FUNCTION_NAME="${PROJECT_NAME}-backup"
LAYER_NAME="postgresql-client-tools"

echo "Updating backup Lambda function to use PostgreSQL Layer..."
echo ""

# Get the latest layer version
LAYER_ARN=$(aws lambda list-layer-versions \
  --layer-name "$LAYER_NAME" \
  --region "$REGION" \
  --query 'LayerVersions[0].LayerVersionArn' \
  --output text 2>/dev/null || echo "")

if [ -z "$LAYER_ARN" ] || [ "$LAYER_ARN" == "None" ]; then
  echo "❌ Error: Lambda Layer '$LAYER_NAME' not found"
  echo "Create it first: ./scripts/create-pg-layer.sh"
  exit 1
fi

echo "Found layer: $LAYER_ARN"
echo ""

# Get current function configuration
CURRENT_LAYERS=$(aws lambda get-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --region "$REGION" \
  --query 'Layers[*].Arn' \
  --output text 2>/dev/null || echo "")

# Update function to use the layer
echo "Updating Lambda function configuration..."

# Update layers (keep existing layers if any, add PostgreSQL layer)
if [ -n "$CURRENT_LAYERS" ] && [ "$CURRENT_LAYERS" != "None" ]; then
  # Append to existing layers
  LAYERS="$CURRENT_LAYERS $LAYER_ARN"
else
  LAYERS="$LAYER_ARN"
fi

# Update function with layer
aws lambda update-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --layers $LAYERS \
  --region "$REGION" > /dev/null

# Update environment variables to include /opt/bin in PATH
echo "Updating PATH environment variable..."
CURRENT_ENV=$(aws lambda get-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --region "$REGION" \
  --query 'Environment.Variables' \
  --output json)

# Add PATH if not present, or update it
UPDATED_ENV=$(echo "$CURRENT_ENV" | jq '. + {PATH: "/opt/bin:$PATH"}')

aws lambda update-function-configuration \
  --function-name "$FUNCTION_NAME" \
  --environment "Variables=$UPDATED_ENV" \
  --region "$REGION" > /dev/null

echo "✅ Lambda function updated successfully"
echo ""
echo "Function: $FUNCTION_NAME"
echo "Layer: $LAYER_ARN"
echo ""
echo "The backup function can now use pg_dump!"
echo ""
echo "Test it:"
echo "  aws lambda invoke --function-name $FUNCTION_NAME --region $REGION response.json"

