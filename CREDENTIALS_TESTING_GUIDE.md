# Credentials Testing Guide

This guide helps you test the credentials management system end-to-end, including the GUI, API endpoints, and data flow.

## Prerequisites

1. **Environment Variables**:
   ```bash
   export NEON_DATABASE_URL="your-database-url"
   export CREDENTIALS_ENCRYPTION_KEY="your-encryption-key"
   ```

2. **Database Setup**:
   - Ensure the `credentials` table exists (run migration if needed)
   - Ensure you have a user account to log in with

3. **Start Development Server**:
   ```bash
   cd apps/web
   npm run dev
   ```

## Automated Testing

### Run Full Test Suite

Test all credential operations programmatically:

```bash
cd apps/web
NEON_DATABASE_URL="your-url" CREDENTIALS_ENCRYPTION_KEY="your-key" npx tsx scripts/test-credentials-flow.ts
```

This script tests:
- ✅ Encryption/Decryption functionality
- ✅ Field mappings for all provider types
- ✅ Create credentials (all 6 provider types)
- ✅ Read credentials with decryption
- ✅ Update credentials
- ✅ List credentials
- ✅ Cleanup test data

### Expected Output

```
🚀 Starting Credentials Flow Test
============================================================
✅ Environment variables set
✅ Database initialized

🔐 Testing Encryption/Decryption...
✅ Encryption successful
✅ Decryption successful
✅ Decrypted data matches original

🔍 Testing field mappings for all provider types...
✅ woocommerce: consumerKey, consumerSecret (metadata: baseUrl)
✅ shopify: accessToken (metadata: shop)
✅ walmart: clientId, clientSecret (metadata: environment)
✅ amazon: clientId, clientSecret, refreshToken (metadata: sellerId)
✅ shippo: apiKey
✅ stripe: apiKey

📝 Creating woocommerce credential: Test WooCommerce Store...
✅ Created with ID: 1

[... similar for all provider types ...]

📖 Reading credential ID: 1...
✅ Found credential: Test WooCommerce Store
✅ Decrypted credentials successfully
✅ All credential fields match
✅ All metadata fields match

[... similar for all credentials ...]

📋 Listing all credentials...
✅ Found 6 credentials
📦 woocommerce: 1 credential(s)
📦 shopify: 1 credential(s)
[... etc ...]

✏️  Updating credential ID: 1...
✅ Credential updated successfully

🧹 Cleaning up test credentials...
✅ Cleaned up test credentials

============================================================
✅ All tests passed!
```

## Manual GUI Testing

### 1. Access Credentials Page

1. Start the dev server: `cd apps/web && npm run dev`
2. Navigate to `http://localhost:3000`
3. Log in with your credentials
4. Click on "Credentials" in the sidebar

### 2. Test Create Credential

For each provider type, test creating a new credential:

#### WooCommerce
1. Click "Add Credential"
2. Select "WooCommerce" from provider dropdown
3. Fill in:
   - **Name**: `Test Store`
   - **Code**: `test-store`
   - **Base URL**: `https://example.com`
   - **Consumer Key**: `ck_test_123456`
   - **Consumer Secret**: `cs_test_789012`
   - **Active**: ✓
4. Click "Save"
5. ✅ Verify: Credential appears in WooCommerce section

#### Shopify
1. Click "Add Credential"
2. Select "Shopify"
3. Fill in:
   - **Name**: `Test Shopify Store`
   - **Code**: `test-shopify`
   - **Shop Domain**: `test-store.myshopify.com`
   - **Access Token**: `shpat_test_abcdef`
4. Click "Save"
5. ✅ Verify: Credential appears in Shopify section

#### Walmart
1. Click "Add Credential"
2. Select "Walmart"
3. Fill in:
   - **Name**: `Test Walmart Store`
   - **Code**: `test-walmart`
   - **Client ID**: `walmart_client_123`
   - **Client Secret**: `walmart_secret_456`
   - **Environment**: `Sandbox` or `Production`
4. Click "Save"
5. ✅ Verify: Credential appears in Walmart section

#### Amazon
1. Click "Add Credential"
2. Select "Amazon"
3. Fill in:
   - **Name**: `Test Amazon Store`
   - **Code**: `test-amazon`
   - **Client ID**: `amazon_client_123`
   - **Client Secret**: `amazon_secret_456`
   - **Refresh Token**: `amazon_refresh_789`
   - **Seller ID**: `A1B2C3D4E5F6G7`
4. Click "Save"
5. ✅ Verify: Credential appears in Amazon section

#### Shippo
1. Click "Add Credential"
2. Select "Shippo"
3. Fill in:
   - **Name**: `Test Shippo`
   - **Code**: `test-shippo`
   - **API Key**: `shippo_test_key_123`
4. Click "Save"
5. ✅ Verify: Credential appears in Shippo section

#### Stripe
1. Click "Add Credential"
2. Select "Stripe"
3. Fill in:
   - **Name**: `Test Stripe`
   - **Code**: `test-stripe`
   - **API Key**: `sk_test_123456`
4. Click "Save"
5. ✅ Verify: Credential appears in Stripe section

### 3. Test Edit Credential

**Critical Test**: This is the main fix we implemented!

1. Find an existing credential in the list
2. Click the **Edit** button (pencil icon)
3. ✅ **VERIFY**: 
   - Form should show a loading spinner briefly
   - All fields should populate with actual values (not empty!)
   - Credential fields (passwords/keys) should be populated
   - Metadata fields (URLs, domains, etc.) should be populated
4. Modify a field (e.g., change the name)
5. Click "Save"
6. ✅ Verify: Changes are saved and reflected in the list

**Expected Behavior**:
- ✅ Form fields populate immediately after loading
- ✅ No empty password fields
- ✅ All metadata fields show correct values
- ✅ Can edit and save successfully

### 4. Test View Credential

1. Click the **Eye** icon on any credential
2. ✅ Verify: Credentials are displayed (masked with •)
3. ✅ Verify: All credential fields are shown
4. Click the **Eye Off** icon to close

### 5. Test Connection Status

1. Wait for automatic connection tests (runs on page load)
2. ✅ Verify: Status indicators appear:
   - 🟢 Green circle = Connected
   - 🔴 Red alert = Disconnected/Error
   - ⚪ Gray circle = Not tested
3. Click the **Refresh** icon to manually test
4. ✅ Verify: Status updates after test completes

### 6. Test Delete Credential

1. Click the **Trash** icon on a test credential
2. Confirm deletion
3. ✅ Verify: Credential is removed from the list

## API Endpoint Testing

### Using curl or Postman

#### 1. List Credentials
```bash
curl -X GET http://localhost:3000/api/credentials \
  -H "Cookie: your-session-cookie"
```

#### 2. Get Single Credential (with decrypted data)
```bash
curl -X GET http://localhost:3000/api/credentials/1 \
  -H "Cookie: your-session-cookie"
```

#### 3. Create Credential
```bash
curl -X POST http://localhost:3000/api/credentials \
  -H "Content-Type: application/json" \
  -H "Cookie: your-session-cookie" \
  -d '{
    "providerType": "woocommerce",
    "name": "Test Store",
    "code": "test-store",
    "credentials": {
      "consumerKey": "ck_test_123",
      "consumerSecret": "cs_test_456"
    },
    "metadata": {
      "baseUrl": "https://example.com"
    },
    "isActive": true
  }'
```

#### 4. Update Credential
```bash
curl -X PUT http://localhost:3000/api/credentials/1 \
  -H "Content-Type: application/json" \
  -H "Cookie: your-session-cookie" \
  -d '{
    "name": "Updated Store Name",
    "credentials": {
      "consumerKey": "ck_updated_123",
      "consumerSecret": "cs_updated_456"
    }
  }'
```

#### 5. Test Connection
```bash
curl -X POST http://localhost:3000/api/credentials/1/test \
  -H "Cookie: your-session-cookie"
```

#### 6. Delete Credential
```bash
curl -X DELETE http://localhost:3000/api/credentials/1 \
  -H "Cookie: your-session-cookie"
```

## Common Issues & Solutions

### Issue: "Failed to decrypt credentials"
**Solution**: Ensure `CREDENTIALS_ENCRYPTION_KEY` is set and matches in both backend and frontend

### Issue: Form fields are empty when editing
**Solution**: This should be fixed! If still happening:
1. Check browser console for errors
2. Verify the API endpoint `/api/credentials/[id]` returns decrypted data
3. Check that `editingCredential` query is loading successfully

### Issue: Connection test fails
**Solution**: 
- Verify credentials are correct
- Check network connectivity
- Some providers may require specific IP whitelisting

### Issue: Credentials not appearing
**Solution**:
- Check database connection
- Verify credentials table exists
- Check browser console for API errors

## Verification Checklist

After testing, verify:

- [ ] Can create credentials for all 6 provider types
- [ ] Edit form populates all fields correctly (CRITICAL)
- [ ] Can view credentials (masked)
- [ ] Can update credentials
- [ ] Can delete credentials
- [ ] Connection tests work
- [ ] Status indicators display correctly
- [ ] Encryption/decryption works
- [ ] All field mappings are correct
- [ ] No console errors
- [ ] Loading states work properly

## Next Steps

Once testing is complete:
1. Remove any test credentials
2. Document any issues found
3. Verify production environment has same encryption key
4. Test in production environment

