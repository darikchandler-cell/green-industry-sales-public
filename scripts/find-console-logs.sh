#!/bin/bash
# Find all console.log/error/warn/debug statements in the codebase
# Helps identify files that need migration to structured logging

set -e

echo "=========================================="
echo "Finding Console Statements"
echo "=========================================="
echo ""

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Find all console statements
echo "Searching for console.log, console.error, console.warn, console.debug..."
echo ""

# Count by file
echo "Files with console statements:"
echo ""

# Web app
WEB_COUNT=$(grep -r "console\.\(log\|error\|warn\|debug\)" apps/web --include="*.ts" --include="*.tsx" --exclude-dir=node_modules 2>/dev/null | wc -l | tr -d ' ')
echo -e "${GREEN}Web app:${NC} ${WEB_COUNT} console statements found"

# Backend
BACKEND_COUNT=$(grep -r "console\.\(log\|error\|warn\|debug\)" apps/backend/src --include="*.ts" --exclude-dir=node_modules 2>/dev/null | wc -l | tr -d ' ')
echo -e "${GREEN}Backend:${NC} ${BACKEND_COUNT} console statements found"

echo ""
echo "=========================================="
echo "Detailed Breakdown by File"
echo "=========================================="
echo ""

echo "Web App Files:"
grep -r "console\.\(log\|error\|warn\|debug\)" apps/web --include="*.ts" --include="*.tsx" --exclude-dir=node_modules -l 2>/dev/null | while read file; do
  count=$(grep -c "console\.\(log\|error\|warn\|debug\)" "$file" 2>/dev/null || echo "0")
  echo "  $file: $count statements"
done

echo ""
echo "Backend Files:"
grep -r "console\.\(log\|error\|warn\|debug\)" apps/backend/src --include="*.ts" --exclude-dir=node_modules -l 2>/dev/null | while read file; do
  count=$(grep -c "console\.\(log\|error\|warn\|debug\)" "$file" 2>/dev/null || echo "0")
  echo "  $file: $count statements"
done

echo ""
echo "=========================================="
echo "Migration Priority"
echo "=========================================="
echo ""
echo "Priority order for migration:"
echo "  1. API routes (apps/web/app/api/**/*.ts) - Highest priority"
echo "  2. Dashboard components (apps/web/app/dashboard/**/*.tsx)"
echo "  3. Backend sync scripts (apps/backend/src/sync/**/*.ts)"
echo "  4. Other backend files"
echo ""
echo "Use logWithFallback() helper for gradual migration"
echo "Example: Replace console.log('message', data) with logWithFallback('info', 'message', data)"


