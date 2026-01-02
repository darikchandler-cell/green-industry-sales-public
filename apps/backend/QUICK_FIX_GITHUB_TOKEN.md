# Quick Fix: GitHub Token Setup

## The Problem
The bug reporting system is working for emails, but GitHub issues aren't being created because the token is not configured.

## Quick Solution (5 minutes)

### Step 1: Create GitHub Token
1. **Open this link**: https://github.com/settings/tokens/new
   - Or go to: GitHub → Your Profile → Settings → Developer settings → Personal access tokens → Tokens (classic) → Generate new token (classic)

2. **Fill in the form**:
   - **Note**: `Revnitic Bug Reporter`
   - **Expiration**: Choose 90 days (or custom)
   - **Scopes**: Check ✅ `repo` (Full control of private repositories)
     - This automatically includes: `repo:status`, `repo_deployment`, `public_repo`, `repo:invite`, `security_events`

3. **Click "Generate token"** at the bottom

4. **Copy the token immediately** (you won't see it again!)
   - It will look like: `REDACTED_GITHUB_TOKEN`

### Step 2: Add Token to .env
```bash
# Edit the .env file in apps/backend/
# Replace this line:
GITHUB_TOKEN=your_github_token_here

# With your actual token:
GITHUB_TOKEN=ghp_your_actual_token_here
```

### Step 3: Validate Setup
```bash
cd apps/backend
npm run validate:github-token
```

This will test:
- ✅ Token is valid
- ✅ Repository access
- ✅ Issue creation permissions
- ✅ Token scopes

### Step 4: Test Bug Reporting
```bash
npm run test:bug-reporter
```

## Verification

After setup, you should see:
- ✅ Validation script passes all checks
- ✅ Test creates GitHub issues (not just emails)
- ✅ Issues appear at: https://github.com/darikchandler-cell/green-industry-sales/issues

## Troubleshooting

**"Bad credentials" error?**
- Token may be expired or invalid
- Generate a new token and update .env

**"Repository not found" error?**
- Check `GITHUB_REPO_OWNER=darikchandler-cell` is correct
- Check `GITHUB_REPO_NAME=green-industry-sales` is correct
- Verify repository exists and is accessible

**"Access denied" error?**
- Token needs `repo` scope for private repos
- Or `public_repo` scope for public repos
- Regenerate token with correct scopes

## Security Notes
- ⚠️ Never commit the token to git (already in .gitignore)
- 🔒 In production, use AWS Secrets Manager or environment variables
- 🔄 Rotate tokens periodically
- 🗑️ Revoke old tokens when done

## Current Status
- ✅ Email reporting: **WORKING**
- ⚠️ GitHub issues: **NEEDS TOKEN** (this fix)

Once you add the token, both will work automatically!






