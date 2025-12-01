# Encryption Key Fix Guide

## Issue
The GUI is showing: "Error: Failed to decrypt credentials: Decryption failed: Invalid encryption key or corrupted data. The encryption key may have changed."

## Root Cause
The `CREDENTIALS_ENCRYPTION_KEY` environment variable is not set or is different between:
- Backend environment (where credentials were encrypted)
- Next.js API routes (where credentials are decrypted for the GUI)

## Solution

### For Local Development:
1. Check if `CREDENTIALS_ENCRYPTION_KEY` is set in `apps/web/.env.local`:
   ```bash
   cat apps/web/.env.local | grep CREDENTIALS_ENCRYPTION_KEY
   ```

2. If not set, copy it from `apps/backend/.env`:
   ```bash
   # Get the key from backend
   grep CREDENTIALS_ENCRYPTION_KEY apps/backend/.env
   
   # Add it to web .env.local
   echo "CREDENTIALS_ENCRYPTION_KEY=your-key-here" >> apps/web/.env.local
   ```

3. Restart the Next.js dev server:
   ```bash
   cd apps/web
   npm run dev
   ```

### For Vercel Production:
1. Go to Vercel Dashboard → Your Project → Settings → Environment Variables
2. Add or verify `CREDENTIALS_ENCRYPTION_KEY` is set
3. Make sure it matches the value used in your backend
4. Redeploy the application

### Verify the Key Matches:
The encryption key must be **exactly the same** in:
- `apps/backend/.env` (for encrypting/decrypting in sync process)
- `apps/web/.env.local` or Vercel env vars (for decrypting in API routes)

### If Credentials Were Encrypted with Different Key:
If credentials were encrypted with a different key, you need to re-encrypt them:

1. Set the OLD key temporarily:
   ```bash
   export CREDENTIALS_ENCRYPTION_KEY="old-key"
   ```

2. Run the re-encryption script:
   ```bash
   cd apps/backend
   npm run re-encrypt-credentials
   ```

3. Set the NEW key:
   ```bash
   export CREDENTIALS_ENCRYPTION_KEY="new-key"
   ```

4. Update all environment variables with the new key

## Testing
After fixing the key:
1. Restart the Next.js dev server
2. Navigate to `/dashboard/credentials`
3. Connection status should now display correctly
4. You should be able to view credential details without decryption errors

