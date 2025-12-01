#!/bin/bash
# Create Lambda Layer with PostgreSQL Client Tools
#
# This script creates a Lambda Layer containing pg_dump and required libraries
# for use in the database backup Lambda function.
#
# Requirements:
# - Docker (for building in Amazon Linux 2 environment)
# - AWS CLI configured

set -e

REGION="us-west-2"
LAYER_NAME="postgresql-client-tools"
LAYER_VERSION="1"

echo "Creating PostgreSQL client tools Lambda Layer..."
echo ""

# Check if Docker is available
if ! command -v docker &> /dev/null; then
  echo "❌ Error: Docker is required to build the Lambda Layer"
  echo "Install Docker: https://docs.docker.com/get-docker/"
  exit 1
fi

# Create temporary directory for layer
TEMP_DIR=$(mktemp -d)
LAYER_DIR="$TEMP_DIR/layer"
mkdir -p "$LAYER_DIR/bin"

echo "Building PostgreSQL client tools in Docker (Amazon Linux 2)..."
echo "This may take a few minutes..."

# Build PostgreSQL tools in Amazon Linux 2 container
docker run --rm \
  -v "$LAYER_DIR:/output" \
  amazonlinux:2 \
  bash -c "
    yum update -y && \
    yum install -y postgresql15 postgresql15-libs && \
    cp /usr/bin/pg_dump /output/bin/ && \
    cp /usr/bin/pg_restore /output/bin/ && \
    cp /usr/lib64/libpq.so.5 /output/lib/ 2>/dev/null || \
    cp /usr/lib/libpq.so.5 /output/lib/ 2>/dev/null || true && \
    cp /usr/lib64/libssl.so.1.1 /output/lib/ 2>/dev/null || \
    cp /usr/lib/libssl.so.1.1 /output/lib/ 2>/dev/null || true && \
    cp /usr/lib64/libcrypto.so.1.1 /output/lib/ 2>/dev/null || \
    cp /usr/lib/libcrypto.so.1.1 /output/lib/ 2>/dev/null || true
  "

# Create lib directory if it doesn't exist
mkdir -p "$LAYER_DIR/lib"

# Create layer structure
echo "Packaging Lambda Layer..."
cd "$LAYER_DIR"
zip -r layer.zip bin lib > /dev/null 2>&1 || {
  # If zip fails, try creating structure manually
  mkdir -p python/lib/python3.9/site-packages 2>/dev/null || true
  # Copy binaries to standard location
  mkdir -p bin
  mv bin/* . 2>/dev/null || true
  zip -r layer.zip . > /dev/null
}

LAYER_ZIP="$LAYER_DIR/layer.zip"

# Check if layer exists
if [ -f "$LAYER_ZIP" ]; then
  LAYER_SIZE=$(du -h "$LAYER_ZIP" | cut -f1)
  echo "✅ Layer created: $LAYER_SIZE"
else
  echo "❌ Failed to create layer zip"
  exit 1
fi

# Publish Lambda Layer
echo ""
echo "Publishing Lambda Layer to AWS..."
LAYER_ARN=$(aws lambda publish-layer-version \
  --layer-name "$LAYER_NAME" \
  --description "PostgreSQL client tools (pg_dump, pg_restore) for Lambda" \
  --zip-file "fileb://$LAYER_ZIP" \
  --compatible-runtimes nodejs20.x nodejs18.x \
  --region "$REGION" \
  --query 'LayerVersionArn' \
  --output text)

if [ -n "$LAYER_ARN" ]; then
  echo "✅ Lambda Layer published: $LAYER_ARN"
  echo ""
  echo "=========================================="
  echo "Layer Setup Complete!"
  echo "=========================================="
  echo ""
  echo "Layer ARN: $LAYER_ARN"
  echo ""
  echo "Next steps:"
  echo "1. Update the backup Lambda function to use this layer:"
  echo "   aws lambda update-function-configuration \\"
  echo "     --function-name green-industry-sales-backup \\"
  echo "     --layers $LAYER_ARN \\"
  echo "     --region $REGION"
  echo ""
  echo "2. Update PATH in Lambda function to include /opt/bin:"
  echo "   Add to Lambda environment: PATH=/opt/bin:\$PATH"
  echo ""
else
  echo "❌ Failed to publish layer"
  exit 1
fi

# Cleanup
rm -rf "$TEMP_DIR"

echo "✅ Done!"

