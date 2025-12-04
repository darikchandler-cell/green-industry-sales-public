# Credentials Sync Verification ✅

## Status

✅ **Encryption Key Synchronized Across All Environments**

### Key Configuration
- **Backend (.env)**: `699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3`
- **Web Local (.env.local)**: `699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3` ✅
- **Vercel Production**: `699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3` ✅
- **Vercel Preview**: `699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3` ✅
- **Vercel Development**: `699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3` ✅

## What This Means

✅ **Local and Production are in sync** - The same encryption key is used everywhere
✅ **No need to re-enter credentials** - Credentials encrypted locally will work in production
✅ **No need to re-enter credentials** - Credentials encrypted in production will work locally

## How It Works

1. **Same Database**: Both local and production use the same Neon database
2. **Same Encryption Key**: Both environments use the same `CREDENTIALS_ENCRYPTION_KEY`
3. **Same Encryption Algorithm**: Both use AES-256-GCM with the same salt (`credentials-salt`)

This means:
- Credentials entered locally → Encrypted with key → Stored in database → Can be decrypted in production ✅
- Credentials entered in production → Encrypted with key → Stored in database → Can be decrypted locally ✅

## Testing

### Test All Credentials Locally

```bash
# From project root
./scripts/test-all-credentials-decryption.sh
```

This will:
1. Get the encryption key from `apps/backend/.env`
2. Test decryption of all active credentials in the database
3. Report which credentials can/cannot be decrypted

### Test Individual Credential

```bash
cd apps/web
CREDENTIALS_ENCRYPTION_KEY=699621e1159c220f272ae22cf0ad75a6cc48fb8b06abeeff585340a80b14d0e3 \
NEON_DATABASE_URL=your-db-url \
npx tsx scripts/verify-encryption-key-match.ts
```

## Verification Checklist

After deployment, verify:

- [ ] All WooCommerce credentials show connection status (not "Encryption key mismatch")
- [ ] Can click "Test" on any credential without decryption errors
- [ ] Can click "Edit" on any credential and see the form pre-filled
- [ ] Can click "View" on any credential and see decrypted values
- [ ] Local development shows the same credentials as production
- [ ] No need to re-enter any credentials

## If Credentials Still Don't Work

If you see "Encryption key mismatch" after verifying the key is correct:

1. **The credential was encrypted with a different key:**
   - Click "Edit" on the credential
   - Re-enter the same values (or just click Save if form is pre-filled)
   - This will re-encrypt with the current key

2. **Verify the key is actually set:**
   ```bash
   # Check backend
   grep CREDENTIALS_ENCRYPTION_KEY apps/backend/.env
   
   # Check web local
   grep CREDENTIALS_ENCRYPTION_KEY apps/web/.env.local
   
   # Check Vercel
   cd apps/web && vercel env ls | grep CREDENTIALS_ENCRYPTION_KEY
   ```

3. **Test decryption:**
   ```bash
   ./scripts/test-all-credentials-decryption.sh
   ```

## Maintenance

### Keep Keys in Sync

Use the sync script whenever you change the encryption key:

```bash
./scripts/fix-production-encryption-key.sh
```

This ensures:
- Backend `.env` is the source of truth
- Web `.env.local` matches backend
- Vercel environment variables match backend

### Never Change the Key Without Re-encrypting

If you need to change the encryption key:

1. **Backup your database first!**
2. Use the re-encryption script:
   ```bash
   cd apps/backend
   npm run re-encrypt-credentials
   ```
3. Update the key in all environments
4. Test that all credentials still work

## Files

- `scripts/fix-production-encryption-key.sh` - Sync encryption key across environments
- `scripts/test-all-credentials-decryption.sh` - Test all credentials can be decrypted
- `apps/web/scripts/verify-encryption-key-match.ts` - TypeScript script to verify key match

