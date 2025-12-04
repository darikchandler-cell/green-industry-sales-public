#!/bin/bash

# Pre-Deployment Verification Script
# Checks that everything is ready for Vercel deployment

set -e

echo "🔍 Pre-Deployment Verification..."
echo ""

ERRORS=0
WARNINGS=0

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to check command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo -e "${RED}❌ Error: Must run from project root${NC}"
    exit 1
fi

echo "📦 Checking Dependencies..."
if [ ! -d "node_modules" ]; then
    echo -e "${YELLOW}⚠️  Root node_modules not found. Run: npm install${NC}"
    ((WARNINGS++))
else
    echo -e "${GREEN}✅ Root dependencies installed${NC}"
fi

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

# TypeScript checking
echo "🔍 Running TypeScript Checks..."
if command_exists npm; then
    if npm run typecheck > /tmp/typecheck.log 2>&1; then
        echo -e "${GREEN}✅ TypeScript checks passed${NC}"
    else
        echo -e "${RED}❌ TypeScript errors found${NC}"
        cat /tmp/typecheck.log | tail -20
        ((ERRORS++))
    fi
else
    echo -e "${YELLOW}⚠️  npm not found, skipping typecheck${NC}"
    ((WARNINGS++))
fi

echo ""

# Build verification
echo "🏗️  Verifying Builds..."
echo "Building backend..."
if cd apps/backend && npm run build > /tmp/backend-build.log 2>&1; then
    echo -e "${GREEN}✅ Backend build succeeded${NC}"
    cd ../..
else
    echo -e "${RED}❌ Backend build failed${NC}"
    cat /tmp/backend-build.log | tail -20
    cd ../..
    ((ERRORS++))
fi

echo "Building frontend..."
if cd apps/web && npm run build > /tmp/frontend-build.log 2>&1; then
    echo -e "${GREEN}✅ Frontend build succeeded${NC}"
    cd ../..
else
    echo -e "${RED}❌ Frontend build failed${NC}"
    cat /tmp/frontend-build.log | tail -20
    cd ../..
    ((ERRORS++))
fi

echo ""

# Check for console.log in production code
echo "🔍 Checking for console.log statements..."
CONSOLE_LOGS=$(find apps/web/app apps/web/components apps/web/lib -name "*.ts" -o -name "*.tsx" 2>/dev/null | xargs grep -l "console\.log\|console\.debug" 2>/dev/null | wc -l | tr -d ' ')
if [ "$CONSOLE_LOGS" -gt 0 ]; then
    echo -e "${YELLOW}⚠️  Found $CONSOLE_LOGS file(s) with console.log/debug${NC}"
    echo "   Consider removing or using proper logging"
    ((WARNINGS++))
else
    echo -e "${GREEN}✅ No console.log statements found${NC}"
fi

echo ""

# Check environment variables documentation
echo "📋 Checking Environment Variables Documentation..."
if [ -f "VERCEL_ENV_VARS.md" ]; then
    echo -e "${GREEN}✅ VERCEL_ENV_VARS.md exists${NC}"
    
    # Check if required vars are documented
    REQUIRED_VARS=("NEON_DATABASE_URL" "NEXTAUTH_SECRET" "NEXTAUTH_URL" "CREDENTIALS_ENCRYPTION_KEY")
    for var in "${REQUIRED_VARS[@]}"; do
        if grep -q "$var" VERCEL_ENV_VARS.md; then
            echo -e "${GREEN}   ✅ $var documented${NC}"
        else
            echo -e "${YELLOW}   ⚠️  $var not found in documentation${NC}"
            ((WARNINGS++))
        fi
    done
else
    echo -e "${YELLOW}⚠️  VERCEL_ENV_VARS.md not found${NC}"
    ((WARNINGS++))
fi

echo ""

# Check git status
echo "📝 Checking Git Status..."
if command_exists git; then
    if [ -n "$(git status --porcelain)" ]; then
        echo -e "${YELLOW}⚠️  Uncommitted changes detected${NC}"
        echo "   Consider committing before deploying"
        ((WARNINGS++))
    else
        echo -e "${GREEN}✅ All changes committed${NC}"
    fi
    
    CURRENT_BRANCH=$(git branch --show-current)
    echo "   Current branch: $CURRENT_BRANCH"
    
    if [ "$CURRENT_BRANCH" != "main" ] && [ "$CURRENT_BRANCH" != "master" ]; then
        echo -e "${YELLOW}   ⚠️  Not on main branch (deployments typically happen from main)${NC}"
        ((WARNINGS++))
    fi
else
    echo -e "${YELLOW}⚠️  git not found, skipping git checks${NC}"
    ((WARNINGS++))
fi

echo ""

# Check for .env files in git (should be ignored)
echo "🔒 Checking Security..."
if command_exists git; then
    if git ls-files | grep -q "\.env"; then
        echo -e "${RED}❌ .env files found in git (security risk!)${NC}"
        echo "   Remove them: git rm --cached apps/*/.env*"
        ((ERRORS++))
    else
        echo -e "${GREEN}✅ No .env files in git${NC}"
    fi
else
    echo -e "${YELLOW}⚠️  git not found, skipping security check${NC}"
    ((WARNINGS++))
fi

echo ""

# Check Vercel configuration
echo "⚙️  Checking Vercel Configuration..."
if [ -f "vercel.json" ]; then
    echo -e "${GREEN}✅ vercel.json exists${NC}"
else
    echo -e "${YELLOW}⚠️  vercel.json not found${NC}"
    ((WARNINGS++))
fi

if [ -d ".vercel" ]; then
    echo -e "${GREEN}✅ .vercel directory exists${NC}"
    if [ -f ".vercel/project.json" ]; then
        PROJECT_NAME=$(grep -o '"name":"[^"]*"' .vercel/project.json | cut -d'"' -f4)
        echo "   Project: $PROJECT_NAME"
    fi
else
    echo -e "${YELLOW}⚠️  .vercel directory not found (project may not be linked)${NC}"
    ((WARNINGS++))
fi

echo ""

# Summary
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

if [ $ERRORS -eq 0 ] && [ $WARNINGS -eq 0 ]; then
    echo -e "${GREEN}✅ All checks passed! Ready to deploy.${NC}"
    echo ""
    echo "Next steps:"
    echo "  1. Review PRE_DEPLOYMENT_CHECKLIST.md"
    echo "  2. Verify environment variables in Vercel (see VERCEL_ENV_VARS.md)"
    echo "  3. Push to main branch: git push origin main"
    echo ""
    exit 0
elif [ $ERRORS -eq 0 ]; then
    echo -e "${YELLOW}⚠️  Pre-deployment check complete with $WARNINGS warning(s)${NC}"
    echo "Review the warnings above. Deployment may proceed, but review recommended."
    echo ""
    exit 0
else
    echo -e "${RED}❌ Pre-deployment check failed: $ERRORS error(s), $WARNINGS warning(s)${NC}"
    echo "Please fix the errors above before deploying."
    echo ""
    exit 1
fi
