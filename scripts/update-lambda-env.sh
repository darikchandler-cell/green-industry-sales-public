#!/bin/bash
# Update Lambda Functions with Environment Variables

set -e

REGION="us-west-2"
PROJECT_NAME="green-industry-sales"

echo "Updating Lambda function environment variables..."

# Create temporary file for environment variables JSON
ENV_FILE=$(mktemp)

# Use Python to properly parse .env file and create JSON
python3 << 'PYTHON_SCRIPT' > "$ENV_FILE"
import json
import re
import os

env_vars = {}
env_path = "apps/backend/.env"

if os.path.exists(env_path):
    with open(env_path, 'r') as f:
        content = f.read()
    
    # Parse .env file handling multi-line values
    current_key = None
    current_value = []
    
    for line in content.split('\n'):
        line = line.strip()
        # Skip comments and empty lines
        if not line or line.startswith('#'):
            continue
        
        # Check if this is a key=value line
        if '=' in line and not line.startswith(' '):
            # Save previous key if exists
            if current_key:
                value = '\n'.join(current_value).strip()
                # Remove surrounding quotes
                value = re.sub(r"^['\"]|['\"]$", '', value)
                env_vars[current_key] = value
                current_value = []
            
            # Parse new key=value
            parts = line.split('=', 1)
            current_key = parts[0].strip()
            if len(parts) > 1:
                current_value.append(parts[1])
        elif current_key:
            # Continuation of multi-line value
            current_value.append(line)
    
    # Save last key
    if current_key:
        value = '\n'.join(current_value).strip()
        value = re.sub(r"^['\"]|['\"]$", '', value)
        env_vars[current_key] = value

print(json.dumps(env_vars))
PYTHON_SCRIPT

ENV_JSON=$(cat "$ENV_FILE")
rm "$ENV_FILE"

echo "Updating sync function..."
aws lambda update-function-configuration \
  --function-name "${PROJECT_NAME}-sync" \
  --environment "Variables=$ENV_JSON" \
  --region "$REGION" \
  --query '{Name:FunctionName,HasEnv:to_string(Environment != null)}' \
  --output json

echo ""
echo "Updating summary function..."
aws lambda update-function-configuration \
  --function-name "${PROJECT_NAME}-summary" \
  --environment "Variables=$ENV_JSON" \
  --region "$REGION" \
  --query '{Name:FunctionName,HasEnv:to_string(Environment != null)}' \
  --output json

echo ""
echo "✅ Environment variables updated"

