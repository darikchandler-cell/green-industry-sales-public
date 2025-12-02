# Fix Credentials in Production

## Issue
Credentials are showing decryption errors in production because the `CREDENTIALS_ENCRYPTION_KEY` environment variable doesn't match the key used to encrypt the credentials.

## Solution

### Step 1: Set Encryption Key in Vercel

1. Go to your Vercel project dashboard
2. Navigate to **Settings** → **Environment Variables**
3. Add or update `CREDENTIALS_ENCRYPTION_KEY`:
   - **Name**: `CREDENTIALS_ENCRYPTION_KEY`
   - **Value**: The same encryption key used in your backend/local environment
   - **Environment**: Select **Production** (and Preview/Development if needed)
4. **Important**: The key must be exactly the same as in your backend `.env` file

### Step 2: Get the Correct Encryption Key

If you don't know the current encryption key:

```bash
# Check your local backend .env file
cd apps/backend
grep CREDENTIALS_ENCRYPTION_KEY .env
```

The key should be a 64-character hex string (32 bytes) or a passphrase.

### Step 3: Redeploy

After setting the environment variable:
1. Go to Vercel dashboard → **Deployments**
2. Click **Redeploy** on the latest deployment
3. Or push a new commit to trigger a deployment

### Step 4: Re-enter Credentials (If Key Changed)

If the encryption key was different, you'll need to re-enter credentials:

1. Go to the Credentials page
2. Click **Edit** on each credential showing a decryption error
3. Re-enter the credential values (they will be re-encrypted with the new key)
4. Click **Save**

## Alternative: Re-encrypt All Credentials

If you have many credentials and want to re-encrypt them all:

1. **Backup your database first!**
2. Use the re-encryption script (if available) or manually update each credential
3. Make sure the encryption key is set correctly before re-encrypting

## Verification

After fixing:
1. Refresh the Credentials page
2. Decryption errors should be gone
3. All action buttons (Edit, View, Test, Delete) should work
4. Connection tests should work

## Prevention

- Always use the same encryption key in:
  - Backend `.env` file
  - Frontend `.env.local` file  
  - Vercel production environment variables
  - Any other deployment environments

- Document where the encryption key is stored
- Never change the encryption key after credentials are encrypted (unless you re-encrypt everything)

