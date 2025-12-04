# Amazon SP-API Integration - Complete

## ✅ What Was Done

### 1. Fixed Endpoint Format
- **Issue**: DNS resolution failed for `sellingpartnerapi-us-west-2.amazon.com`
- **Solution**: Use geographic codes (`na`, `eu`, `fe`) instead of AWS region names
- **Implementation**: Added `getSPApiEndpoint()` function that maps AWS regions → geographic codes
- **Result**: ✅ Endpoints now resolve correctly

### 2. Created AWS Credentials
- **IAM User**: `sp-api-user`
- **Access Key ID**: `REDACTED_AWS_ACCESS_KEY_ID`
- **Secret Access Key**: `w+06YqKu5C0mId6AtaM0urI+J+/1DsWXIRdDYawj`
- **IAM Role**: `SellingPartnerAPIRole`
- **Role ARN**: `arn:aws:iam::231211042332:role/SellingPartnerAPIRole`

### 3. Updated Database Credential
- ✅ Rebuilt Amazon credential with all credentials:
  - LWA credentials (Client ID, Secret, Refresh Token)
  - AWS credentials (Access Key, Secret Key, Role ARN)
  - Metadata (Region, Seller ID, Marketplace IDs)

### 4. Implemented AWS Signature V4 Signing
- ✅ Added `@aws-sdk/signature-v4` and `@aws-sdk/protocol-http` packages
- ✅ Created `signRequest()` function to sign SP-API requests
- ✅ Updated `fetchAmazonOrdersPage()` to use signing
- ✅ Updated `fetchAmazonOrderItems()` to use signing
- ✅ Updated `fetchOrders()` to pass AWS credentials

### 5. Updated Credential Loading
- ✅ Modified `loadCredentialsFromDB()` to extract AWS credentials
- ✅ Sets environment variables for AWS credentials with proper prefix

### 6. Updated GUI
- ✅ Added AWS credential fields to Amazon credential form:
  - AWS Access Key ID
  - AWS Secret Access Key
  - IAM Role ARN
- ✅ Fields are properly connected to form data

## 📋 Files Changed

### Backend
- `apps/backend/src/sources/amazon.ts` - Added AWS Signature V4 signing
- `apps/backend/src/utils/loadCredentialsFromDB.ts` - Extract AWS credentials
- `apps/backend/src/scripts/rebuild-amazon-credential.ts` - Script to update credential
- `apps/backend/package.json` - Added AWS SDK packages

### Frontend
- `apps/web/app/dashboard/credentials/CredentialsClient.tsx` - Added AWS credential fields

## ⚠️  Next Steps (Manual)

### 1. Authorize IAM Role in Amazon Seller Central
1. Go to [Amazon Seller Central](https://sellercentral.amazon.com)
2. Navigate to **Apps & Services** > **Develop Apps**
3. Find your SP-API application
4. Edit the application
5. Add the IAM Role ARN: `arn:aws:iam::231211042332:role/SellingPartnerAPIRole`
6. Authorize the role

**This is required for the API to work!**

### 2. Test the Integration

Once the role is authorized, test with:

```bash
cd apps/backend
npm run sync:orders
```

Or test just Amazon:

```bash
cd apps/backend
npm run test:amazon
```

## 🔍 How It Works

1. **Credential Loading**: 
   - Loads from database → decrypts → sets in `process.env` with prefix
   - Format: `AMAZON_{CODE}_CLIENT_ID`, `AMAZON_{CODE}_AWS_ACCESS_KEY_ID`, etc.

2. **Authentication**:
   - Gets LWA token using Client ID, Secret, Refresh Token
   - Signs requests with AWS Signature V4 using Access Key, Secret Key
   - Includes both LWA token and AWS signature in headers

3. **Endpoint**:
   - Maps region `us-west-2` → geographic code `na`
   - Uses: `https://sellingpartnerapi-na.amazon.com`

## 📝 Credential Structure

The Amazon credential in the database now contains:

```json
{
  "clientId": "...",
  "clientSecret": "...",
  "refreshToken": "...",
  "awsAccessKeyId": "REDACTED_AWS_ACCESS_KEY_ID",
  "awsSecretAccessKey": "...",
  "iamRoleArn": "arn:aws:iam::231211042332:role/SellingPartnerAPIRole"
}
```

Metadata:
```json
{
  "region": "us-west-2",
  "sellerId": "A3IZT1XRHEMH9Z",
  "marketplaceIds": ["ATVPDKIKX0DER"],
  "iamRoleArn": "arn:aws:iam::231211042332:role/SellingPartnerAPIRole"
}
```

## ✅ Status

- ✅ Endpoint format fixed
- ✅ AWS credentials created
- ✅ Database credential updated
- ✅ AWS Signature V4 signing implemented
- ✅ Credential loading updated
- ✅ GUI form updated
- ⏳ **Waiting for**: IAM role authorization in Seller Central

Once the role is authorized, Amazon orders should sync successfully!


