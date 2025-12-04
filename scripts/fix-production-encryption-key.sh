#!/bin/bash

# Fix Production Encryption Key
# This script helps ensure CREDENTIALS_ENCRYPTION_KEY matches between local and production

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}🔐 Production Encryption Key Fix${NC}\n"

# Check if Vercel CLI is installed
if ! command -v vercel &> /dev/null; then
    echo -e "${RED}❌ Error: Vercel CLI is not installed${NC}"
    echo "Install it with: npm i -g vercel"
    exit 1
fi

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

echo -e "${GREEN}✅ Found encryption key in backend .env${NC}"
echo -e "${BLUE}Key (first 20 chars): ${ENCRYPTION_KEY:0:20}...${NC}\n"

# Check current Vercel environment variables
echo -e "${BLUE}📋 Checking current Vercel environment variables...${NC}"
cd apps/web

VERCEL_KEY=$(vercel env ls 2>/dev/null | grep "CREDENTIALS_ENCRYPTION_KEY" | head -1 || echo "")

if [ -z "$VERCEL_KEY" ]; then
    echo -e "${YELLOW}⚠️  CREDENTIALS_ENCRYPTION_KEY not found in Vercel${NC}"
    echo -e "${BLUE}Setting encryption key in Vercel...${NC}"
    
    # Set for all environments
    echo "$ENCRYPTION_KEY" | vercel env add CREDENTIALS_ENCRYPTION_KEY production
    echo "$ENCRYPTION_KEY" | vercel env add CREDENTIALS_ENCRYPTION_KEY preview
    echo "$ENCRYPTION_KEY" | vercel env add CREDENTIALS_ENCRYPTION_KEY development
    
    echo -e "${GREEN}✅ Encryption key set in Vercel for all environments${NC}"
else
    echo -e "${YELLOW}⚠️  CREDENTIALS_ENCRYPTION_KEY already exists in Vercel${NC}"
    echo -e "${BLUE}Current value (first 20 chars): ${VERCEL_KEY:0:20}...${NC}"
    
    read -p "Do you want to update it? (y/n) " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo -e "${BLUE}Removing old key...${NC}"
        vercel env rm CREDENTIALS_ENCRYPTION_KEY production --yes
        vercel env rm CREDENTIALS_ENCRYPTION_KEY preview --yes 2>/dev/null || true
        vercel env rm CREDENTIALS_ENCRYPTION_KEY development --yes 2>/dev/null || true
        
        echo -e "${BLUE}Setting new encryption key...${NC}"
        echo "$ENCRYPTION_KEY" | vercel env add CREDENTIALS_ENCRYPTION_KEY production
        echo "$ENCRYPTION_KEY" | vercel env add CREDENTIALS_ENCRYPTION_KEY preview
        echo "$ENCRYPTION_KEY" | vercel env add CREDENTIALS_ENCRYPTION_KEY development
        
        echo -e "${GREEN}✅ Encryption key updated in Vercel${NC}"
    else
        echo -e "${YELLOW}⚠️  Skipping update${NC}"
    fi
fi

cd ../..

# Check local web .env.local
WEB_ENV="apps/web/.env.local"
if [ -f "$WEB_ENV" ]; then
    LOCAL_KEY=$(grep "^CREDENTIALS_ENCRYPTION_KEY=" "$WEB_ENV" | cut -d '=' -f2- | sed 's/^["'\'']//;s/["'\'']$//' | tr -d '[:space:]')
    
    if [ -z "$LOCAL_KEY" ]; then
        echo -e "${YELLOW}⚠️  CREDENTIALS_ENCRYPTION_KEY not found in $WEB_ENV${NC}"
        echo -e "${BLUE}Adding encryption key to local .env.local...${NC}"
        echo "CREDENTIALS_ENCRYPTION_KEY=$ENCRYPTION_KEY" >> "$WEB_ENV"
        echo -e "${GREEN}✅ Encryption key added to local .env.local${NC}"
    elif [ "$LOCAL_KEY" != "$ENCRYPTION_KEY" ]; then
        echo -e "${YELLOW}⚠️  Encryption key in $WEB_ENV doesn't match backend${NC}"
        read -p "Do you want to update it? (y/n) " -n 1 -r
        echo
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            # Use sed to update the key
            if [[ "$OSTYPE" == "darwin"* ]]; then
                # macOS
                sed -i '' "s|^CREDENTIALS_ENCRYPTION_KEY=.*|CREDENTIALS_ENCRYPTION_KEY=$ENCRYPTION_KEY|" "$WEB_ENV"
            else
                # Linux
                sed -i "s|^CREDENTIALS_ENCRYPTION_KEY=.*|CREDENTIALS_ENCRYPTION_KEY=$ENCRYPTION_KEY|" "$WEB_ENV"
            fi
            echo -e "${GREEN}✅ Encryption key updated in local .env.local${NC}"
        fi
    else
        echo -e "${GREEN}✅ Encryption key matches in local .env.local${NC}"
    fi
else
    echo -e "${YELLOW}⚠️  $WEB_ENV not found, creating it...${NC}"
    echo "CREDENTIALS_ENCRYPTION_KEY=$ENCRYPTION_KEY" > "$WEB_ENV"
    echo -e "${GREEN}✅ Created $WEB_ENV with encryption key${NC}"
fi

echo ""
echo -e "${GREEN}✅ Encryption key sync complete!${NC}"
echo ""
echo -e "${BLUE}Next steps:${NC}"
echo "1. Redeploy your Vercel application:"
echo "   ${YELLOW}cd apps/web && vercel --prod${NC}"
echo ""
echo "2. Or trigger a redeploy from Vercel dashboard"
echo ""
echo "3. After deployment, test your credentials page:"
echo "   ${YELLOW}https://beta.revnitic.com/dashboard/credentials${NC}"
echo ""
echo -e "${YELLOW}⚠️  Note: If credentials were encrypted with a different key, you may need to re-enter them${NC}"

