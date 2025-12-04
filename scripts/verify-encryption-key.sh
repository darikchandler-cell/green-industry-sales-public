#!/bin/bash
# Verify Encryption Key Synchronization
# Ensures CREDENTIALS_ENCRYPTION_KEY matches between backend and web environments

set -e

echo "=========================================="
echo "Encryption Key Synchronization Check"
echo "=========================================="
echo ""

ERRORS=0
WARNINGS=0

# Colors for output
RED='\033[0;31m'
YELLOW='\033[1;33m'
GREEN='\033[0;32m'
NC='\033[0m' # No Color

BACKEND_ENV="apps/backend/.env"
WEB_ENV="apps/web/.env.local"

# Function to extract encryption key from env file
get_encryption_key() {
    local file_path=$1
    if [ -f "$file_path" ]; then
        grep "^CREDENTIALS_ENCRYPTION_KEY=" "$file_path" | cut -d'=' -f2- | sed 's/^["'\'']//;s/["'\'']$//' | tr -d '[:space:]'
    fi
}

# Check if files exist
if [ ! -f "$BACKEND_ENV" ]; then
    echo -e "${RED}✗ ERROR:${NC} Backend environment file not found: ${BACKEND_ENV}"
    echo "   Create it from apps/backend/.env.example"
    exit 1
fi

if [ ! -f "$WEB_ENV" ]; then
    echo -e "${RED}✗ ERROR:${NC} Web environment file not found: ${WEB_ENV}"
    echo "   Create it from apps/web/.env.local.example"
    exit 1
fi

# Extract keys
BACKEND_KEY=$(get_encryption_key "$BACKEND_ENV")
WEB_KEY=$(get_encryption_key "$WEB_ENV")

# Check if keys are set
if [ -z "$BACKEND_KEY" ]; then
    echo -e "${RED}✗ ERROR:${NC} CREDENTIALS_ENCRYPTION_KEY is not set in ${BACKEND_ENV}"
    ((ERRORS++))
fi

if [ -z "$WEB_KEY" ]; then
    echo -e "${RED}✗ ERROR:${NC} CREDENTIALS_ENCRYPTION_KEY is not set in ${WEB_ENV}"
    ((ERRORS++))
fi

# If both keys are set, compare them
if [ -n "$BACKEND_KEY" ] && [ -n "$WEB_KEY" ]; then
    if [ "$BACKEND_KEY" = "$WEB_KEY" ]; then
        echo -e "${GREEN}✓ Encryption keys match${NC}"
        echo "   Backend: ${BACKEND_KEY:0:16}... (hidden)"
        echo "   Web:     ${WEB_KEY:0:16}... (hidden)"
    else
        echo -e "${RED}✗ ERROR:${NC} Encryption keys do NOT match!"
        echo ""
        echo "   Backend key (first 16 chars): ${BACKEND_KEY:0:16}..."
        echo "   Web key (first 16 chars):     ${WEB_KEY:0:16}..."
        echo ""
        echo "   This will cause credential decryption to fail in the web UI."
        echo "   Both keys must be exactly the same."
        echo ""
        echo "   To fix:"
        echo "   1. Copy CREDENTIALS_ENCRYPTION_KEY from apps/backend/.env"
        echo "   2. Paste it into apps/web/.env.local"
        echo "   3. Restart the Next.js dev server"
        ((ERRORS++))
    fi
fi

# Check for placeholder values
if [ -n "$BACKEND_KEY" ]; then
    if [[ "$BACKEND_KEY" == *"your-"* ]] || [[ "$BACKEND_KEY" == *"example"* ]] || [[ "$BACKEND_KEY" == *"change"* ]]; then
        echo -e "${YELLOW}⚠ WARNING:${NC} Backend encryption key appears to be a placeholder"
        echo "   Please set a real encryption key in ${BACKEND_ENV}"
        ((WARNINGS++))
    fi
fi

if [ -n "$WEB_KEY" ]; then
    if [[ "$WEB_KEY" == *"your-"* ]] || [[ "$WEB_KEY" == *"example"* ]] || [[ "$WEB_KEY" == *"change"* ]]; then
        echo -e "${YELLOW}⚠ WARNING:${NC} Web encryption key appears to be a placeholder"
        echo "   Please set a real encryption key in ${WEB_ENV}"
        ((WARNINGS++))
    fi
fi

# Check key length (should be 64 hex characters or longer for string-based keys)
if [ -n "$BACKEND_KEY" ] && [ ${#BACKEND_KEY} -lt 32 ]; then
    echo -e "${YELLOW}⚠ WARNING:${NC} Backend encryption key is shorter than recommended (${#BACKEND_KEY} chars)"
    echo "   Recommended: 32+ characters for security"
    ((WARNINGS++))
fi

if [ -n "$WEB_KEY" ] && [ ${#WEB_KEY} -lt 32 ]; then
    echo -e "${YELLOW}⚠ WARNING:${NC} Web encryption key is shorter than recommended (${#WEB_KEY} chars)"
    echo "   Recommended: 32+ characters for security"
    ((WARNINGS++))
fi

echo ""
echo "=========================================="
echo "Verification Summary"
echo "=========================================="
echo ""

if [ $ERRORS -eq 0 ]; then
    echo -e "${GREEN}✓ Encryption key synchronization verified${NC}"
    if [ $WARNINGS -gt 0 ]; then
        echo -e "${YELLOW}⚠ ${WARNINGS} warning(s)${NC}"
    fi
    exit 0
else
    echo -e "${RED}✗ ${ERRORS} error(s) found${NC}"
    if [ $WARNINGS -gt 0 ]; then
        echo -e "${YELLOW}⚠ ${WARNINGS} warning(s)${NC}"
    fi
    echo ""
    echo "Please fix the errors before proceeding."
    exit 1
fi


