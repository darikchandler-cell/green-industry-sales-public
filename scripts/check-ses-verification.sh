#!/bin/bash
# Check SES Email Verification Status
# Verifies that the alert email address is verified in AWS SES

set -e

REGION="us-west-2"
EMAIL="reports@hollowventures.com"

echo "=========================================="
echo "SES Email Verification Check"
echo "=========================================="
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Check if AWS CLI is available
if ! command -v aws > /dev/null 2>&1; then
  echo -e "${RED}✗ AWS CLI not installed${NC}"
  echo "   Install AWS CLI: https://aws.amazon.com/cli/"
  exit 1
fi

# Check if authenticated
if ! aws sts get-caller-identity > /dev/null 2>&1; then
  echo -e "${RED}✗ AWS CLI not authenticated${NC}"
  echo "   Run 'aws configure' to set up credentials"
  exit 1
fi

# Check verification status
echo "Checking verification status for: ${EMAIL}"
echo "Region: ${REGION}"
echo ""

VERIFICATION=$(aws ses get-identity-verification-attributes \
  --identities "$EMAIL" \
  --region "$REGION" \
  --query "VerificationAttributes.\`${EMAIL}\`.VerificationStatus" \
  --output text 2>/dev/null || echo "NotFound")

if [ "$VERIFICATION" = "Success" ]; then
  echo -e "${GREEN}✓ Email is verified: ${EMAIL}${NC}"
  exit 0
elif [ "$VERIFICATION" = "Pending" ]; then
  echo -e "${YELLOW}⚠ Email verification is pending: ${EMAIL}${NC}"
  echo ""
  echo "Check your email inbox for a verification email from AWS SES."
  echo "Click the verification link to complete the process."
  exit 1
elif [ "$VERIFICATION" = "NotFound" ]; then
  echo -e "${RED}✗ Email not found in SES: ${EMAIL}${NC}"
  echo ""
  echo "To verify the email:"
  echo "  1. Go to AWS SES Console: https://console.aws.amazon.com/ses/home?region=${REGION}#/verified-identities"
  echo "  2. Click 'Create identity'"
  echo "  3. Select 'Email address'"
  echo "  4. Enter: ${EMAIL}"
  echo "  5. Click 'Create identity'"
  echo "  6. Check your email and click the verification link"
  exit 1
else
  echo -e "${RED}✗ Email verification status: ${VERIFICATION}${NC}"
  echo ""
  echo "Check AWS SES Console for details:"
  echo "  https://console.aws.amazon.com/ses/home?region=${REGION}#/verified-identities"
  exit 1
fi


