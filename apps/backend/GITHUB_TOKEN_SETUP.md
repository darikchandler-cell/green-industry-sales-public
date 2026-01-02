# GitHub Token Setup for Bug Reporting

## Quick Setup Steps

1. **Go to GitHub Token Settings**
   - Visit: https://github.com/settings/tokens
   - Or: GitHub → Settings → Developer settings → Personal access tokens → Tokens (classic)

2. **Generate New Token**
   - Click "Generate new token" → "Generate new token (classic)"
   - Give it a name: `Revnitic Bug Reporter`
   - Set expiration (recommended: 90 days or custom)

3. **Select Scopes**
   - ✅ Check `repo` (Full control of private repositories)
     - This includes: `public_repo`, `repo:status`, `repo_deployment`, etc.
   - Or if repo is public: `public_repo` only

4. **Generate and Copy Token**
   - Click "Generate token"
   - **IMPORTANT**: Copy the token immediately (you won't see it again!)
   - It will look like: `REDACTED_GITHUB_TOKEN`

5. **Add to .env File**
   ```bash
   GITHUB_TOKEN=ghp_your_actual_token_here
   ```

6. **Verify Configuration**
   - The repo owner and name are already set:
     - `GITHUB_REPO_OWNER=darikchandler-cell`
     - `GITHUB_REPO_NAME=green-industry-sales`

7. **Test the System**
   ```bash
   npm run test:bug-reporter
   ```

## Security Notes

- ⚠️ Never commit the token to git (it's already in .gitignore)
- 🔒 Store in environment variables in production (AWS Lambda, Vercel, etc.)
- 🔄 Rotate tokens periodically
- 🗑️ Revoke old tokens when no longer needed

## Troubleshooting

**Token not working?**
- Check token hasn't expired
- Verify token has `repo` scope
- Ensure repository exists and token has access
- Check token format (should start with `ghp_`)

**Issues not being created?**
- Check `GITHUB_TOKEN` is set correctly
- Check `GITHUB_REPO_OWNER` and `GITHUB_REPO_NAME` match your repo
- Check CloudWatch logs for GitHub API errors

**Emails still work without token?**
- Yes! Email reporting works independently
- GitHub issue creation requires the token






