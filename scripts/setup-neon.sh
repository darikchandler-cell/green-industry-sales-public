#!/bin/bash
# Setup Neon Database for Green Industry Sales

set -e

echo "Creating Neon project: green-industry-sales"
PROJECT_OUTPUT=$(neonctl projects create --name green-industry-sales --region us-west-2 --output json)

PROJECT_ID=$(echo "$PROJECT_OUTPUT" | jq -r '.project.id')
BRANCH_ID=$(echo "$PROJECT_OUTPUT" | jq -r '.branch.id')
ENDPOINT=$(echo "$PROJECT_OUTPUT" | jq -r '.endpoints[0].host')

echo "Project created: $PROJECT_ID"
echo "Branch ID: $BRANCH_ID"
echo "Endpoint: $ENDPOINT"

# Get connection string
echo "Getting connection string..."
CONNECTION_STRING=$(neonctl connection-string --project-id "$PROJECT_ID" --database-name neondb)

echo ""
echo "=========================================="
echo "Neon Database Setup Complete!"
echo "=========================================="
echo ""
echo "Add this to your apps/backend/.env file:"
echo ""
echo "NEON_DATABASE_URL=$CONNECTION_STRING"
echo ""
echo "Now run the schema:"
echo "psql \"$CONNECTION_STRING\" -f apps/backend/src/schema.sql"
echo ""

