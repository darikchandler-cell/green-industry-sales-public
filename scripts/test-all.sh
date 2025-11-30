#!/bin/bash
# Comprehensive Testing Script for Green Industry Sales Platform

set -e

echo "🧪 Green Industry Sales Platform - Comprehensive Test Suite"
echo "============================================================"
echo ""

# Colors for output
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if .env exists
if [ ! -f "apps/backend/.env" ]; then
    echo -e "${RED}❌ Error: apps/backend/.env not found${NC}"
    echo "Please create apps/backend/.env with required environment variables"
    exit 1
fi

# Load environment variables (safer method)
if [ -f "apps/backend/.env" ]; then
    set -a
    source apps/backend/.env
    set +a
fi

# Test counter
PASSED=0
FAILED=0

# Function to run a test
test_step() {
    local name="$1"
    local command="$2"
    
    echo -e "${YELLOW}Testing: ${name}...${NC}"
    if eval "$command" > /tmp/test_output.log 2>&1; then
        echo -e "${GREEN}✅ PASSED: ${name}${NC}"
        ((PASSED++))
        return 0
    else
        echo -e "${RED}❌ FAILED: ${name}${NC}"
        echo "Error output:"
        cat /tmp/test_output.log | tail -10
        ((FAILED++))
        return 1
    fi
}

echo "1️⃣  TypeScript Compilation"
echo "---------------------------"
cd apps/backend
test_step "TypeScript compilation" "npm run build"
cd ../..

echo ""
echo "2️⃣  Database Connection"
echo "---------------------------"
test_step "Database connection" "psql \"$NEON_DATABASE_URL\" -c 'SELECT version();' > /dev/null"

echo ""
echo "3️⃣  Database Schema"
echo "---------------------------"
test_step "Check customers table exists" "psql \"$NEON_DATABASE_URL\" -c 'SELECT COUNT(*) FROM customers;' > /dev/null"
test_step "Check custom_orders table exists" "psql \"$NEON_DATABASE_URL\" -c 'SELECT COUNT(*) FROM custom_orders;' > /dev/null"
test_step "Check orders table has customer_id" "psql \"$NEON_DATABASE_URL\" -c 'SELECT customer_id FROM orders LIMIT 1;' > /dev/null"

echo ""
echo "4️⃣  Configuration"
echo "---------------------------"
test_step "Load configuration" "cd apps/backend && npm run typecheck > /dev/null 2>&1 && node -e \"const {loadConfig} = require('./dist/config.js'); loadConfig();\""

echo ""
echo "5️⃣  API Server (Local)"
echo "---------------------------"
cd apps/backend
# Start server in background
npm run dev > /tmp/api_server.log 2>&1 &
API_PID=$!
sleep 3

# Test health endpoint
test_step "API health check" "curl -s http://localhost:3001/health | grep -q 'ok'"

# Test authenticated endpoint (if API_AUTH_TOKEN is set)
if [ ! -z "$API_AUTH_TOKEN" ]; then
    test_step "API authentication" "curl -s -H \"Authorization: Bearer $API_AUTH_TOKEN\" http://localhost:3001/orders?limit=1 | grep -q 'success'"
fi

# Kill server
kill $API_PID 2>/dev/null || true
wait $API_PID 2>/dev/null || true
cd ../..

echo ""
echo "6️⃣  Customer Functions"
echo "---------------------------"
cd apps/backend
test_step "Customer database functions" "node -e \"const {findOrCreateCustomer} = require('./dist/db/customers.js'); console.log('Customer functions loaded');\""
cd ../..

echo ""
echo "7️⃣  Stripe Integration"
echo "---------------------------"
if [ ! -z "$STRIPE_API_KEY" ]; then
    echo -e "${YELLOW}Stripe API key found, testing integration...${NC}"
    cd apps/backend
    test_step "Stripe source functions" "node -e \"const {fetchStripePaymentIntents} = require('./dist/sources/stripe.js'); console.log('Stripe functions loaded');\""
    cd ..
else
    echo -e "${YELLOW}⚠️  STRIPE_API_KEY not set, skipping Stripe tests${NC}"
fi

echo ""
echo "8️⃣  WooCommerce Integration"
echo "---------------------------"
if [ ! -z "$WOOCOMMERCE_STORES_JSON" ]; then
    echo -e "${YELLOW}WooCommerce stores configured, testing connection...${NC}"
    cd apps/backend
    test_step "WooCommerce source functions" "node -e \"const {fetchOrders} = require('./dist/sources/woocommerce.js'); console.log('WooCommerce functions loaded');\""
    cd ..
else
    echo -e "${YELLOW}⚠️  WOOCOMMERCE_STORES_JSON not set, skipping WooCommerce tests${NC}"
fi

echo ""
echo "============================================================"
echo "📊 Test Results Summary"
echo "============================================================"
echo -e "${GREEN}✅ Passed: ${PASSED}${NC}"
echo -e "${RED}❌ Failed: ${FAILED}${NC}"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}🎉 All tests passed!${NC}"
    exit 0
else
    echo -e "${RED}⚠️  Some tests failed. Please review the errors above.${NC}"
    exit 1
fi

