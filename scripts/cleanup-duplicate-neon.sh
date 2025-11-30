#!/bin/bash
# Cleanup duplicate Neon project

set -e

DUPLICATE_PROJECT_ID="snowy-snow-05279179"
ACTIVE_PROJECT_ID="crimson-boat-26875140"

echo "⚠️  WARNING: This will delete the duplicate Neon project!"
echo ""
echo "Duplicate Project: $DUPLICATE_PROJECT_ID (green-industry-sales in us-east-1)"
echo "Active Project: $ACTIVE_PROJECT_ID (green-industry-sales in us-east-2)"
echo ""
echo "The active project is the one currently in use."
echo ""
read -p "Are you sure you want to delete the duplicate? (yes/no): " confirm

if [ "$confirm" != "yes" ]; then
  echo "Cancelled."
  exit 0
fi

echo "Deleting duplicate project: $DUPLICATE_PROJECT_ID..."
neonctl projects delete --project-id "$DUPLICATE_PROJECT_ID"

echo ""
echo "✅ Duplicate project deleted!"
echo ""
echo "Active project remains: $ACTIVE_PROJECT_ID"

