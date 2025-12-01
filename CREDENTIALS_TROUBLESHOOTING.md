# Credentials Troubleshooting Guide

## "Unsupported state or unable to authenticate data" Error

This error occurs when the encryption key used to decrypt credentials doesn't match the key used to encrypt them.

### Root Cause

The credentials were encrypted with one encryption key, but you're trying to decrypt them with a different key. This happens when:

1. **Different keys in backend vs frontend** - The encryption key must be IDENTICAL in both places
2. **Key changed after encryption** - If you changed the encryption key, all existing credentials need to be re-encrypted
3. **Vercel environment variable not set** - The key might not be set in Vercel production environment

### Solution

#### Step 1: Verify Encryption Key is Set

Check that the encryption key is set in both places:

**Backend (.env):**
```bash
cd apps/backend
grep CREDENTIALS_ENCRYPTION_KEY .env
```

**Frontend (.env.local):**
```bash
cd apps/web
grep CREDENTIALS_ENCRYPTION_KEY .env.local
```

**Vercel Production:**
```bash
cd apps/web
vercel env ls
```

#### Step 2: Ensure Keys Match

The encryption key must be **exactly the same** in:
- `apps/backend/.env`
- `apps/web/.env.local`
- Vercel environment variables (production)

#### Step 3: Fix the Issue

**Option A: Use the Same Key Everywhere**

1. Get the key from backend:
   ```bash
   cd apps/backend
   grep CREDENTIALS_ENCRYPTION_KEY .env | cut -d '=' -f2-
   ```

2. Set it in frontend:
   ```bash
   cd apps/web
   echo "CREDENTIALS_ENCRYPTION_KEY=<paste-key-here>" >> .env.local
   ```

3. Set it in Vercel:
   ```bash
   cd apps/web
   vercel env add CREDENTIALS_ENCRYPTION_KEY production
   # Paste the key when prompted
   ```

4. Redeploy:
   ```bash
   vercel --prod
   ```

**Option B: Re-encrypt All Credentials (if keys don't match)**

If the keys are different and you can't recover the original key, you'll need to:

1. Delete all credentials from the database
2. Set a new encryption key everywhere
3. Re-add all credentials through the GUI

```sql
-- WARNING: This deletes all credentials!
DELETE FROM credentials;
```

Then re-add them through the credentials management page.

### Verification

After fixing the encryption key:

1. Test a connection in the credentials page
2. Check browser console for any errors
3. Verify credentials can be viewed/edited

### Common Issues

**Issue:** "Failed to decrypt credentials"
- **Fix:** Encryption key mismatch - ensure same key everywhere

**Issue:** "Invalid credentials" when testing connection
- **Fix:** This is different - the API credentials themselves are wrong, not the encryption

**Issue:** Credentials work locally but not in Vercel
- **Fix:** Vercel environment variable not set or different key

### Prevention

1. **Always use the same encryption key** in all environments
2. **Never change the encryption key** after credentials are encrypted (unless you re-encrypt everything)
3. **Store the encryption key securely** - use a password manager
4. **Document the key location** - know where it's stored

### Getting the Current Encryption Key

If you need to find the current key:

```bash
# Backend
cd apps/backend && grep CREDENTIALS_ENCRYPTION_KEY .env

# Frontend
cd apps/web && grep CREDENTIALS_ENCRYPTION_KEY .env.local

# Vercel (requires vercel CLI)
cd apps/web && vercel env pull .env.vercel && grep CREDENTIALS_ENCRYPTION_KEY .env.vercel
```

