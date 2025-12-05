#!/bin/bash
echo "Testing Dashboard APIs..."
echo ""

# Test summary endpoint
echo "1. Testing /api/metrics/summary"
curl -s "http://localhost:3003/api/metrics/summary?from=2024-01-01&to=2024-12-31" | jq -r '.success, .error // "No error"'
echo ""

# Test profitability endpoint  
echo "2. Testing /api/metrics/profitability"
curl -s "http://localhost:3003/api/metrics/profitability?from=2024-01-01&to=2024-12-31" | jq -r '.success, .error // "No error"'
echo ""

# Test trends endpoint
echo "3. Testing /api/metrics/trends"
curl -s "http://localhost:3003/api/metrics/trends?from=2024-01-01&to=2024-12-31&granularity=day" | jq -r '.success, .error // "No error"'
echo ""

echo "Done. Check output above for errors."

