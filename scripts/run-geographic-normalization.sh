#!/bin/bash

# Run Geographic Data Normalization Migration
# This script normalizes country and state data in the database

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo "==================================="
echo "Geographic Data Normalization"
echo "==================================="
echo ""

cd "$PROJECT_ROOT/apps/backend"

echo "Running migration..."
npx tsx src/migrations/normalizeGeographicData.ts

echo ""
echo "Migration complete!"

