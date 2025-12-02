#!/bin/bash
# Pre-Deployment Validation Script
# Runs all validation checks before deploying to AWS

set -e

echo "=========================================="
echo "Pre-Deployment Validation"
echo "=========================================="
echo ""

ERRORS=0

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Check 1: Environment Variables
echo "1. Checking environment variables..."
if ./scripts/validate-env.sh; then
  echo -e "${GREEN}✓ Environment variables validated${NC}"
else
  echo -e "${RED}✗ Environment variable validation failed${NC}"
  ((ERRORS++))
fi
echo ""

# Check 2: Encryption Key Sync
echo "2. Checking encryption key synchronization..."
if ./scripts/verify-encryption-key.sh; then
  echo -e "${GREEN}✓ Encryption keys synchronized${NC}"
else
  echo -e "${RED}✗ Encryption key synchronization failed${NC}"
  ((ERRORS++))
fi
echo ""

# Check 3: Backend Build
echo "3. Checking backend build..."
cd apps/backend
if npm run build > /dev/null 2>&1; then
  echo -e "${GREEN}✓ Backend builds successfully${NC}"
else
  echo -e "${RED}✗ Backend build failed${NC}"
  echo "Run 'cd apps/backend && npm run build' to see errors"
  ((ERRORS++))
fi
cd ../..
echo ""

# Check 4: Web Build
echo "4. Checking web frontend build..."
cd apps/web
if npm run build > /dev/null 2>&1; then
  echo -e "${GREEN}✓ Web frontend builds successfully${NC}"
else
  echo -e "${RED}✗ Web frontend build failed${NC}"
  echo "Run 'cd apps/web && npm run build' to see errors"
  ((ERRORS++))
fi
cd ../..
echo ""

# Check 5: AWS CLI
echo "5. Checking AWS CLI configuration..."
if command -v aws > /dev/null 2>&1; then
  if aws sts get-caller-identity > /dev/null 2>&1; then
    echo -e "${GREEN}✓ AWS CLI configured and authenticated${NC}"
    ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text 2>/dev/null || echo "unknown")
    echo "   Account ID: ${ACCOUNT_ID}"
  else
    echo -e "${YELLOW}⚠ AWS CLI not authenticated${NC}"
    echo "   Run 'aws configure' to set up credentials"
    ((ERRORS++))
  fi
else
  echo -e "${RED}✗ AWS CLI not installed${NC}"
  echo "   Install AWS CLI: https://aws.amazon.com/cli/"
  ((ERRORS++))
fi
echo ""

# Check 6: Required AWS Resources
echo "6. Checking AWS resources..."
REGION="us-west-2"
PROJECT_NAME="green-industry-sales"

# Check IAM Role
if aws iam get-role --role-name "${PROJECT_NAME}-lambda-role" --region "$REGION" > /dev/null 2>&1; then
  echo -e "${GREEN}✓ IAM role exists: ${PROJECT_NAME}-lambda-role${NC}"
else
  echo -e "${YELLOW}⚠ IAM role not found: ${PROJECT_NAME}-lambda-role${NC}"
  echo "   Run './scripts/setup-aws.sh' to create it"
fi

# Check S3 Bucket
BUCKET_NAME="green-industry-sales-lambda-deploy-1764543246"
if aws s3 ls "s3://${BUCKET_NAME}" > /dev/null 2>&1; then
  echo -e "${GREEN}✓ S3 bucket exists: ${BUCKET_NAME}${NC}"
else
  echo -e "${YELLOW}⚠ S3 bucket not found: ${BUCKET_NAME}${NC}"
  echo "   Run './scripts/setup-aws.sh' to create it"
fi

# Check Lambda Functions
SYNC_FUNCTION="${PROJECT_NAME}-sync"
if aws lambda get-function --function-name "$SYNC_FUNCTION" --region "$REGION" > /dev/null 2>&1; then
  echo -e "${GREEN}✓ Lambda function exists: ${SYNC_FUNCTION}${NC}"
else
  echo -e "${YELLOW}⚠ Lambda function not found: ${SYNC_FUNCTION}${NC}"
  echo "   Run './scripts/deploy-lambdas.sh' to create it"
fi

SUMMARY_FUNCTION="${PROJECT_NAME}-summary"
if aws lambda get-function --function-name "$SUMMARY_FUNCTION" --region "$REGION" > /dev/null 2>&1; then
  echo -e "${GREEN}✓ Lambda function exists: ${SUMMARY_FUNCTION}${NC}"
else
  echo -e "${YELLOW}⚠ Lambda function not found: ${SUMMARY_FUNCTION}${NC}"
  echo "   Run './scripts/deploy-lambdas.sh' to create it"
fi

API_FUNCTION="${PROJECT_NAME}-api"
if aws lambda get-function --function-name "$API_FUNCTION" --region "$REGION" > /dev/null 2>&1; then
  echo -e "${GREEN}✓ Lambda function exists: ${API_FUNCTION}${NC}"
else
  echo -e "${YELLOW}⚠ Lambda function not found: ${API_FUNCTION}${NC}"
  echo "   Run './scripts/deploy-lambdas.sh' to create it"
fi
echo ""

# Check 7: SES Email Verification
echo "7. Checking SES email verification..."
if ./scripts/check-ses-verification.sh > /dev/null 2>&1; then
  echo -e "${GREEN}✓ SES email verified${NC}"
else
  echo -e "${YELLOW}⚠ SES email not verified${NC}"
  echo "   Verify reports@hollowventures.com in AWS SES Console"
fi
echo ""

# Summary
echo "=========================================="
echo "Validation Summary"
echo "=========================================="
echo ""

if [ $ERRORS -eq 0 ]; then
  echo -e "${GREEN}✓ All critical checks passed!${NC}"
  echo ""
  echo "You can proceed with deployment:"
  echo "  1. ./scripts/deploy-lambdas.sh"
  echo "  2. ./scripts/setup-api-gateway.sh"
  exit 0
else
  echo -e "${RED}✗ ${ERRORS} critical error(s) found${NC}"
  echo ""
  echo "Please fix the errors before deploying."
  exit 1
fi

