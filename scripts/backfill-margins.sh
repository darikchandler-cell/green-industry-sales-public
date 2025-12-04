#!/bin/bash
#
# Backfill margins for Amazon and Walmart orders
#
# This script:
# 1. Runs the migration to add platform_fee, total_cogs, net_margin columns
# 2. Backfills the margin calculation for all orders
#
# Usage:
#   ./scripts/backfill-margins.sh [--force] [--platforms-only] [--summary]
#
# Options:
#   --force           Re-calculate margins even if already set
#   --platforms-only  Only process Amazon and Walmart orders
#   --summary         Only show summary, don't backfill
#
# Prerequisites:
#   - Source apps/backend/.env first or have NEON_DATABASE_URL set
#   - Example: source apps/backend/.env && ./scripts/backfill-margins.sh

set -e

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check environment
if [ -z "$NEON_DATABASE_URL" ]; then
    echo -e "${RED}Error: NEON_DATABASE_URL is not set${NC}"
    echo ""
    echo "Please set the environment variables first:"
    echo "  source apps/backend/.env"
    echo "  # or"
    echo "  export NEON_DATABASE_URL='postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=require'"
    exit 1
fi

# Get script directory
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

cd "$PROJECT_ROOT"

echo -e "${GREEN}=== Backfill Margins for Orders ===${NC}"
echo ""

# Step 1: Run migration
echo -e "${YELLOW}Step 1: Running migration to add margin columns...${NC}"
npx tsx apps/backend/src/migrations/run-margin-migration.ts

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✅ Migration completed${NC}"
else
    echo -e "${RED}❌ Migration failed${NC}"
    exit 1
fi

echo ""

# Step 2: Run backfill
echo -e "${YELLOW}Step 2: Backfilling margins...${NC}"
npx tsx apps/backend/src/scripts/backfill-margins.ts "$@"

if [ $? -eq 0 ]; then
    echo -e "${GREEN}✅ Backfill completed${NC}"
else
    echo -e "${RED}❌ Backfill failed${NC}"
    exit 1
fi

echo ""
echo -e "${GREEN}=== All done! ===${NC}"

