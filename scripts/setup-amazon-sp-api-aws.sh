#!/bin/bash
# Setup AWS IAM User and Role for Amazon SP-API
# This script creates the necessary AWS resources for Amazon Selling Partner API access

set -e

echo "🚀 Setting up AWS IAM for Amazon SP-API"
echo "========================================"
echo ""

# Get AWS account ID
echo "📋 Getting AWS account information..."
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
echo "   Account ID: $ACCOUNT_ID"
echo ""

# IAM User name for SP-API
IAM_USER_NAME="sp-api-user"
IAM_ROLE_NAME="SellingPartnerAPIRole"

echo "🔧 Creating IAM User: $IAM_USER_NAME"
echo "-----------------------------------"

# Check if user already exists
if aws iam get-user --user-name "$IAM_USER_NAME" &>/dev/null; then
    echo "   ⚠️  User $IAM_USER_NAME already exists"
    read -p "   Delete and recreate? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "   🗑️  Deleting existing user..."
        # Delete access keys first
        for key_id in $(aws iam list-access-keys --user-name "$IAM_USER_NAME" --query 'AccessKeyMetadata[].AccessKeyId' --output text 2>/dev/null); do
            if [ ! -z "$key_id" ]; then
                aws iam delete-access-key --user-name "$IAM_USER_NAME" --access-key-id "$key_id" 2>/dev/null || true
            fi
        done
        # Delete user
        aws iam delete-user --user-name "$IAM_USER_NAME" 2>/dev/null || true
    else
        echo "   Using existing user"
    fi
fi

# Create user if it doesn't exist
if ! aws iam get-user --user-name "$IAM_USER_NAME" &>/dev/null; then
    echo "   ✅ Creating IAM user..."
    aws iam create-user --user-name "$IAM_USER_NAME" --tags Key=Purpose,Value=SP-API Key=CreatedBy,Value=SetupScript
    echo "   ✅ User created"
else
    echo "   ✅ User exists"
fi

echo ""
echo "🔑 Creating Access Keys..."
echo "-------------------------"

# Create access key
ACCESS_KEY_OUTPUT=$(aws iam create-access-key --user-name "$IAM_USER_NAME")
ACCESS_KEY_ID=$(echo "$ACCESS_KEY_OUTPUT" | jq -r '.AccessKey.AccessKeyId')
SECRET_ACCESS_KEY=$(echo "$ACCESS_KEY_OUTPUT" | jq -r '.AccessKey.SecretAccessKey')

echo "   ✅ Access Key created"
echo ""
echo "   ⚠️  IMPORTANT: Save these credentials securely!"
echo "   ==============================================="
echo "   AWS Access Key ID: $ACCESS_KEY_ID"
echo "   AWS Secret Access Key: $SECRET_ACCESS_KEY"
echo "   ==============================================="
echo ""

# Create IAM Role
echo "👤 Creating IAM Role: $IAM_ROLE_NAME"
echo "-----------------------------------"

# Trust policy for SP-API (allows the IAM user to assume the role)
TRUST_POLICY=$(cat <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "AWS": "arn:aws:iam::${ACCOUNT_ID}:user/${IAM_USER_NAME}"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
EOF
)

# Check if role exists
if aws iam get-role --role-name "$IAM_ROLE_NAME" &>/dev/null; then
    echo "   ⚠️  Role $IAM_ROLE_NAME already exists"
    read -p "   Delete and recreate? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        echo "   🗑️  Deleting existing role..."
        # Detach policies first
        for policy_arn in $(aws iam list-attached-role-policies --role-name "$IAM_ROLE_NAME" --query 'AttachedPolicies[].PolicyArn' --output text 2>/dev/null); do
            if [ ! -z "$policy_arn" ]; then
                aws iam detach-role-policy --role-name "$IAM_ROLE_NAME" --policy-arn "$policy_arn" 2>/dev/null || true
            fi
        done
        # Delete role
        aws iam delete-role --role-name "$IAM_ROLE_NAME" 2>/dev/null || true
    else
        echo "   Using existing role"
    fi
fi

# Create role if it doesn't exist
if ! aws iam get-role --role-name "$IAM_ROLE_NAME" &>/dev/null; then
    echo "   ✅ Creating IAM role..."
    aws iam create-role \
        --role-name "$IAM_ROLE_NAME" \
        --assume-role-policy-document "$TRUST_POLICY" \
        --tags Key=Purpose,Value=SP-API Key=CreatedBy,Value=SetupScript
    
    echo "   ✅ Role created"
else
    echo "   ✅ Role exists"
fi

# Get Role ARN
ROLE_ARN=$(aws iam get-role --role-name "$IAM_ROLE_NAME" --query 'Role.Arn' --output text)
echo ""
echo "   Role ARN: $ROLE_ARN"
echo ""

# Attach policy to allow SP-API access
echo "📜 Attaching SP-API Policy..."
echo "----------------------------"

# Create inline policy for SP-API access
# Note: SP-API typically requires minimal permissions - the role is mainly for authentication
POLICY_DOCUMENT=$(cat <<EOF
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "execute-api:Invoke"
      ],
      "Resource": "arn:aws:execute-api:*:*:*"
    }
  ]
}
EOF
)

# Attach inline policy
POLICY_NAME="SP-API-Access-Policy"
echo "   ✅ Attaching policy: $POLICY_NAME"
aws iam put-role-policy \
    --role-name "$IAM_ROLE_NAME" \
    --policy-name "$POLICY_NAME" \
    --policy-document "$POLICY_DOCUMENT"

echo ""
echo "✅ Setup Complete!"
echo "=================="
echo ""
echo "📋 Summary:"
echo "   IAM User: $IAM_USER_NAME"
echo "   IAM Role: $IAM_ROLE_NAME"
echo "   Role ARN: $ROLE_ARN"
echo ""
echo "🔑 Credentials to add to your database:"
echo "   AWS Access Key ID: $ACCESS_KEY_ID"
echo "   AWS Secret Access Key: $SECRET_ACCESS_KEY"
echo "   IAM Role ARN: $ROLE_ARN"
echo ""
echo "⚠️  IMPORTANT:"
echo "   1. Save the Secret Access Key - it won't be shown again!"
echo "   2. Add these credentials to your credentials table in the database"
echo "   3. The Role ARN needs to be authorized in Amazon Seller Central"
echo ""
echo "📝 Next Steps:"
echo "   1. Go to Amazon Seller Central"
echo "   2. Navigate to Apps & Services > Develop Apps"
echo "   3. Edit your SP-API application"
echo "   4. Add the IAM Role ARN: $ROLE_ARN"
echo "   5. Authorize the role"
echo ""

