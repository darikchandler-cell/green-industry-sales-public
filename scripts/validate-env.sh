#!/bin/bash
# Validate Environment Variables
# Checks that all required environment variables are set before deployment

set -e

echo "=========================================="
echo "Environment Variable Validation"
echo "=========================================="
echo ""

ERRORS=0
WARNINGS=0

# Colors for output
RED='\033[0;31m'
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
NC='\033[0m' # No Color

# Function to check if variable is set
check_var() {
    local var_name=$1
    local file_path=$2
    local required=$3
    local description=$4
    
    if [ -f "$file_path" ]; then
        # Check if variable is set (not empty after removing whitespace)
        if grep -q "^${var_name}=" "$file_path" && ! grep "^${var_name}=$" "$file_path" > /dev/null && ! grep "^${var_name}=\s*$" "$file_path" > /dev/null; then
            # Check if it's not a placeholder
            local value=$(grep "^${var_name}=" "$file_path" | cut -d'=' -f2- | sed 's/^["'\'']//;s/["'\'']$//')
            if [[ "$value" == *"your-"* ]] || [[ "$value" == *"example"* ]] || [[ "$value" == *"change"* ]]; then
                echo -e "${YELLOW}⚠ WARNING:${NC} ${var_name} appears to be a placeholder in ${file_path}"
                ((WARNINGS++))
            else
                echo -e "${GREEN}✓${NC} ${var_name} is set"
            fi
        else
            if [ "$required" = "required" ]; then
                echo -e "${RED}✗ ERROR:${NC} ${var_name} is missing or empty in ${file_path}"
                echo "   ${description}"
                ((ERRORS++))
            else
                echo -e "${YELLOW}⚠ WARNING:${NC} ${var_name} is not set (optional: ${description})"
                ((WARNINGS++))
            fi
        fi
    else
        if [ "$required" = "required" ]; then
            echo -e "${RED}✗ ERROR:${NC} Environment file not found: ${file_path}"
            echo "   ${description}"
            ((ERRORS++))
        fi
    fi
}

# Check backend environment variables
echo "Checking Backend Environment (apps/backend/.env)..."
echo ""

BACKEND_ENV="apps/backend/.env"

check_var "NEON_DATABASE_URL" "$BACKEND_ENV" "required" "Database connection string"
check_var "ALERT_EMAIL_FROM" "$BACKEND_ENV" "required" "Email address for sending alerts"
check_var "ALERT_EMAIL_TO" "$BACKEND_ENV" "required" "Email addresses to receive alerts"
check_var "SUMMARY_EMAIL_TO" "$BACKEND_ENV" "required" "Email addresses to receive daily summaries"
check_var "API_AUTH_TOKEN" "$BACKEND_ENV" "required" "API authentication token"
check_var "CREDENTIALS_ENCRYPTION_KEY" "$BACKEND_ENV" "required" "Encryption key for credentials"

# Optional backend variables
check_var "SHIPPO_API_KEY" "$BACKEND_ENV" "optional" "Required only for Shippo shipping cost sync"
check_var "STRIPE_API_KEY" "$BACKEND_ENV" "optional" "Required only for Stripe payment sync"
check_var "CORS_ORIGIN" "$BACKEND_ENV" "optional" "Required in production for CORS security"

echo ""
echo "Checking Web Frontend Environment (apps/web/.env.local)..."
echo ""

WEB_ENV="apps/web/.env.local"

check_var "NEON_DATABASE_URL" "$WEB_ENV" "required" "Database connection string"
check_var "AUTH_SECRET" "$WEB_ENV" "required" "NextAuth session encryption secret (or NEXTAUTH_SECRET)"
check_var "CREDENTIALS_ENCRYPTION_KEY" "$WEB_ENV" "required" "Encryption key for credentials (must match backend)"

# Check for NEXTAUTH_SECRET as alternative to AUTH_SECRET
if [ -f "$WEB_ENV" ]; then
    if ! grep -q "^AUTH_SECRET=" "$WEB_ENV" && ! grep -q "^NEXTAUTH_SECRET=" "$WEB_ENV"; then
        echo -e "${RED}✗ ERROR:${NC} Neither AUTH_SECRET nor NEXTAUTH_SECRET is set in ${WEB_ENV}"
        ((ERRORS++))
    fi
fi

# Optional web variables
check_var "NEXT_PUBLIC_API_BASE_URL" "$WEB_ENV" "optional" "Backend API URL (defaults to localhost:3001)"

echo ""
echo "=========================================="
echo "Validation Summary"
echo "=========================================="
echo ""

if [ $ERRORS -eq 0 ]; then
    echo -e "${GREEN}✓ All required environment variables are set${NC}"
    if [ $WARNINGS -gt 0 ]; then
        echo -e "${YELLOW}⚠ ${WARNINGS} warning(s) about optional variables or placeholders${NC}"
    fi
    echo ""
    echo "You can proceed with deployment."
    exit 0
else
    echo -e "${RED}✗ ${ERRORS} error(s) found${NC}"
    if [ $WARNINGS -gt 0 ]; then
        echo -e "${YELLOW}⚠ ${WARNINGS} warning(s)${NC}"
    fi
    echo ""
    echo "Please fix the errors before deploying."
    exit 1
fi


