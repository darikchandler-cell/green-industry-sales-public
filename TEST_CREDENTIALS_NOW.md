# Quick Test: Credentials Page & GUI

## Quick Start

### Option 1: Automated Test (Recommended)

Run the comprehensive test script:

```bash
cd apps/web
NEON_DATABASE_URL="your-database-url" \
CREDENTIALS_ENCRYPTION_KEY="your-encryption-key" \
npx tsx scripts/test-credentials-flow.ts
```

This will test:
- ✅ Encryption/decryption
- ✅ All provider types (WooCommerce, Shopify, Walmart, Amazon, Shippo, Stripe)
- ✅ Create, Read, Update, Delete operations
- ✅ Field mappings
- ✅ Data integrity

### Option 2: Manual GUI Test

1. **Start the dev server**:
   ```bash
   cd apps/web
   npm run dev
   ```

2. **Open browser**: `http://localhost:3000`

3. **Log in** and navigate to **Credentials** page

4. **Test Edit Functionality** (Main Fix):
   - Click **Edit** on any existing credential
   - ✅ **VERIFY**: Form should show loading spinner, then all fields populate
   - ✅ **VERIFY**: Password/API key fields are NOT empty
   - ✅ **VERIFY**: Metadata fields (URLs, domains) are populated
   - Make a change and save
   - ✅ **VERIFY**: Changes are saved

5. **Test Create**:
   - Click "Add Credential"
   - Create a test credential for any provider type
   - ✅ **VERIFY**: Credential appears in the list

6. **Test View**:
   - Click the eye icon on a credential
   - ✅ **VERIFY**: Credentials are displayed (masked)

7. **Test Connection**:
   - Click the refresh icon
   - ✅ **VERIFY**: Connection status updates

## What Was Fixed

The main issue was that when clicking "Edit", the form fields were empty because:
- The list endpoint doesn't return decrypted credentials (for security)
- The edit form was trying to use `credential.credentials` which was undefined

**Solution**: 
- Now when editing, we fetch the full credential with decrypted data
- Form shows loading state while fetching
- All fields populate correctly once data is loaded

## Expected Behavior

✅ **Edit Form**:
- Shows loading spinner when opening edit mode
- All fields populate with actual values
- Can edit and save successfully

✅ **All Provider Types**:
- WooCommerce: baseUrl, consumerKey, consumerSecret
- Shopify: shop, accessToken
- Walmart: clientId, clientSecret, environment
- Amazon: clientId, clientSecret, refreshToken, sellerId
- Shippo: apiKey
- Stripe: apiKey

## Troubleshooting

**If fields are still empty when editing**:
1. Check browser console for errors
2. Verify `CREDENTIALS_ENCRYPTION_KEY` is set correctly
3. Check network tab - `/api/credentials/[id]` should return data
4. Verify encryption key matches between frontend and backend

**If you see "Failed to decrypt"**:
- Encryption key mismatch - ensure same key in both places

For detailed testing guide, see `CREDENTIALS_TESTING_GUIDE.md`

