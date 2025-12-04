# Production Encryption Key Fix ✅

## Issue
Production credentials were showing "Connection Error: Encryption key mismatch" because the `CREDENTIALS_ENCRYPTION_KEY` in Vercel didn't match the key used to encrypt the credentials in the database.

## Root Cause
- Credentials were encrypted with key: `699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3` (from backend `.env`)
- Vercel production had a different (or missing) encryption key
- When production tried to decrypt credentials, it failed with "Encryption key mismatch"

## Solution Applied

### 1. Updated Vercel Environment Variables
✅ Removed old encryption keys from all environments
✅ Set correct encryption key (`699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3`) in:
   - Production
   - Preview  
   - Development

### 2. Commands Used
```bash
cd apps/web

# Remove old keys
vercel env rm CREDENTIALS_ENCRYPTION_KEY production --yes
vercel env rm CREDENTIALS_ENCRYPTION_KEY preview --yes
vercel env rm CREDENTIALS_ENCRYPTION_KEY development --yes

# Add correct key to all environments
echo "699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3" | vercel env add CREDENTIALS_ENCRYPTION_KEY production
echo "699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3" | vercel env add CREDENTIALS_ENCRYPTION_KEY preview
echo "699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3" | vercel env add CREDENTIALS_ENCRYPTION_KEY development
```

### 3. Redeploy Required
After updating environment variables, you need to redeploy for changes to take effect:

```bash
cd apps/web
vercel --prod
```

Or trigger a redeploy from the Vercel dashboard.

## Verification

After deployment completes:

1. **Check the credentials page:**
   - Go to https://beta.revnitic.com/dashboard/credentials
   - All WooCommerce integrations should no longer show "Connection Error: Encryption key mismatch"
   - Connection status should display correctly

2. **Test a connection:**
   - Click "Test" on any credential
   - Should successfully decrypt and test the connection

3. **Verify credentials work:**
   - Edit button should work
   - View button should show decrypted credentials
   - No decryption errors in the UI

## Prevention

To prevent this issue in the future:

1. **Always use the same encryption key:**
   - `apps/backend/.env` (for backend sync processes)
   - `apps/web/.env.local` (for local development)
   - Vercel environment variables (for production)

2. **Use the sync script:**
   ```bash
   ./scripts/fix-production-encryption-key.sh
   ```
   This script automatically syncs the encryption key from backend `.env` to Vercel and local `.env.local`.

3. **Verify before deploying:**
   ```bash
   # Check backend key
   grep CREDENTIALS_ENCRYPTION_KEY apps/backend/.env
   
   # Check Vercel keys
   cd apps/web && vercel env ls | grep CREDENTIALS_ENCRYPTION_KEY
   ```

## If Credentials Still Don't Work

If after redeploying, credentials still show decryption errors:

1. **The credentials may have been encrypted with a different key:**
   - You'll need to re-enter the credentials
   - When you save them, they'll be re-encrypted with the current key
   - No need to change the actual credential values - just open Edit and Save

2. **Verify the key is correct:**
   ```bash
   # Test decryption locally
   cd apps/web
   CREDENTIALS_ENCRYPTION_KEY=699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3 \
   NEON_DATABASE_URL=your-db-url \
   npx tsx scripts/verify-encryption-key-match.ts
   ```

## Files Created

- `scripts/fix-production-encryption-key.sh` - Script to sync encryption key across environments
- `apps/web/scripts/verify-encryption-key-match.ts` - Script to verify encryption key can decrypt existing credentials

