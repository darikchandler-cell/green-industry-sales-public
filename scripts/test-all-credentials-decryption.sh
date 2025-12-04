#!/bin/bash

# Test All Credentials Decryption
# Verifies that all credentials in the database can be decrypted with the current encryption key

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🔐 Testing All Credentials Decryption${NC}\n"

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo -e "${RED}❌ Error: Must run from project root${NC}"
    exit 1
fi

# Get encryption key from backend .env
BACKEND_ENV="apps/backend/.env"
if [ ! -f "$BACKEND_ENV" ]; then
    echo -e "${RED}❌ Error: Backend .env file not found at $BACKEND_ENV${NC}"
    exit 1
fi

ENCRYPTION_KEY=$(grep "^CREDENTIALS_ENCRYPTION_KEY=" "$BACKEND_ENV" | cut -d '=' -f2- | sed 's/^["'\'']//;s/["'\'']$//' | tr -d '[:space:]')

if [ -z "$ENCRYPTION_KEY" ]; then
    echo -e "${RED}❌ Error: CREDENTIALS_ENCRYPTION_KEY not found in $BACKEND_ENV${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Found encryption key${NC}"
echo -e "${BLUE}Key (first 20 chars): ${ENCRYPTION_KEY:0:20}...${NC}\n"

# Check if NEON_DATABASE_URL is set
if [ -z "$NEON_DATABASE_URL" ]; then
    # Try to get it from backend .env
    NEON_DATABASE_URL=$(grep "^NEON_DATABASE_URL=" "$BACKEND_ENV" | cut -d '=' -f2- | sed 's/^["'\'']//;s/["'\'']$//' | tr -d '[:space:]')
    
    if [ -z "$NEON_DATABASE_URL" ]; then
        echo -e "${RED}❌ Error: NEON_DATABASE_URL not set${NC}"
        echo "Set it as an environment variable or in $BACKEND_ENV"
        exit 1
    fi
fi

echo -e "${BLUE}📋 Running verification script...${NC}\n"

# Run the TypeScript verification script
cd apps/web
export CREDENTIALS_ENCRYPTION_KEY="$ENCRYPTION_KEY"
export NEON_DATABASE_URL="$NEON_DATABASE_URL"

npx tsx scripts/verify-encryption-key-match.ts

EXIT_CODE=$?

cd ../..

if [ $EXIT_CODE -eq 0 ]; then
    echo -e "\n${GREEN}✅ All credentials can be decrypted successfully!${NC}"
    echo -e "${GREEN}✅ Local and production environments are in sync${NC}"
    exit 0
else
    echo -e "\n${RED}❌ Some credentials failed to decrypt${NC}"
    echo -e "${YELLOW}⚠️  You may need to re-enter credentials that failed${NC}"
    exit 1
fi

