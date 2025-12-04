#!/bin/bash

# Local Development Verification Script
# Checks that all required environment files and variables are present
# Tests that servers can start and respond

set -e

echo "🔍 Verifying Local Development Setup..."
echo ""

ERRORS=0
WARNINGS=0

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to check if file exists and has required variables
check_env_file() {
    local file=$1
    local required_vars=("${@:2}")
    
    if [ ! -f "$file" ]; then
        echo -e "${RED}❌ Missing: $file${NC}"
        ((ERRORS++))
        return 1
    fi
    
    echo -e "${GREEN}✅ Found: $file${NC}"
    
    local missing_vars=()
    for var in "${required_vars[@]}"; do
        if ! grep -q "^${var}=" "$file" 2>/dev/null; then
            missing_vars+=("$var")
        fi
    done
    
    if [ ${#missing_vars[@]} -gt 0 ]; then
        echo -e "${YELLOW}⚠️  Missing variables in $file:${NC}"
        for var in "${missing_vars[@]}"; do
            echo -e "   ${YELLOW}- $var${NC}"
        done
        ((WARNINGS++))
    else
        echo -e "${GREEN}   All required variables present${NC}"
    fi
}

# Check backend .env
echo "📦 Checking Backend Environment..."
check_env_file "apps/backend/.env" \
    "NEON_DATABASE_URL" \
    "ALERT_EMAIL_FROM" \
    "ALERT_EMAIL_TO" \
    "SUMMARY_EMAIL_TO" \
    "API_AUTH_TOKEN" \
    "CORS_ORIGIN"

echo ""

# Check frontend .env.local
echo "🌐 Checking Frontend Environment..."
check_env_file "apps/web/.env.local" \
    "NEON_DATABASE_URL" \
    "NEXTAUTH_SECRET" \
    "NEXTAUTH_URL" \
    "NEXT_PUBLIC_API_BASE_URL" \
    "CREDENTIALS_ENCRYPTION_KEY"

echo ""

# Check if ports are available
echo "🔌 Checking Port Availability..."
if lsof -ti:3002 > /dev/null 2>&1; then
    echo -e "${YELLOW}⚠️  Port 3002 is in use (backend port)${NC}"
    ((WARNINGS++))
else
    echo -e "${GREEN}✅ Port 3002 is available${NC}"
fi

if lsof -ti:3003 > /dev/null 2>&1; then
    echo -e "${YELLOW}⚠️  Port 3003 is in use (frontend port)${NC}"
    ((WARNINGS++))
else
    echo -e "${GREEN}✅ Port 3003 is available${NC}"
fi

echo ""

# Check if node_modules exist
echo "📚 Checking Dependencies..."
if [ ! -d "apps/backend/node_modules" ]; then
    echo -e "${YELLOW}⚠️  Backend node_modules not found. Run: cd apps/backend && npm install${NC}"
    ((WARNINGS++))
else
    echo -e "${GREEN}✅ Backend dependencies installed${NC}"
fi

if [ ! -d "apps/web/node_modules" ]; then
    echo -e "${YELLOW}⚠️  Frontend node_modules not found. Run: cd apps/web && npm install${NC}"
    ((WARNINGS++))
else
    echo -e "${GREEN}✅ Frontend dependencies installed${NC}"
fi

echo ""

# Test backend health endpoint (if server is running)
echo "🏥 Testing Backend Health Endpoint..."
if lsof -ti:3002 > /dev/null 2>&1; then
    if curl -s http://localhost:3002/health > /dev/null 2>&1; then
        echo -e "${GREEN}✅ Backend health check passed${NC}"
        curl -s http://localhost:3002/health | head -1
    else
        echo -e "${RED}❌ Backend health check failed${NC}"
        ((ERRORS++))
    fi
else
    echo -e "${YELLOW}⚠️  Backend not running. Start with: cd apps/backend && npm run dev${NC}"
    ((WARNINGS++))
fi

echo ""

# Test frontend accessibility (if server is running)
echo "🌐 Testing Frontend Accessibility..."
if lsof -ti:3003 > /dev/null 2>&1; then
    HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3003 2>/dev/null || echo "000")
    if [ "$HTTP_CODE" = "200" ] || [ "$HTTP_CODE" = "307" ] || [ "$HTTP_CODE" = "302" ]; then
        echo -e "${GREEN}✅ Frontend is accessible (HTTP $HTTP_CODE)${NC}"
    else
        echo -e "${RED}❌ Frontend returned HTTP $HTTP_CODE${NC}"
        ((ERRORS++))
    fi
else
    echo -e "${YELLOW}⚠️  Frontend not running. Start with: cd apps/web && npm run dev${NC}"
    ((WARNINGS++))
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Summary
if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
    echo -e "${GREEN}✅ All checks passed! Local development setup is ready.${NC}"
    echo ""
    echo "To start development:"
    echo "  Terminal 1: cd apps/backend && npm run dev"
    echo "  Terminal 2: cd apps/web && npm run dev"
    echo ""
    echo "Or use: npm run dev:all"
    exit 0
elif [ $ERRORS -eq 0 ]; then
    echo -e "${YELLOW}⚠️  Setup complete with $WARNINGS warning(s)${NC}"
    echo "Review the warnings above and fix if needed."
    exit 0
else
    echo -e "${RED}❌ Setup incomplete: $ERRORS error(s), $WARNINGS warning(s)${NC}"
    echo "Please fix the errors above before proceeding."
    exit 1
fi


