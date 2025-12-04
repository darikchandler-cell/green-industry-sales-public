# Pre-Deployment Checklist

Use this checklist before pushing to Vercel to ensure everything is ready for production.

## Local Testing

- [ ] **All features tested locally**
  - [ ] Frontend loads without errors
  - [ ] Authentication works (login/logout)
  - [ ] All pages accessible
  - [ ] API endpoints respond correctly
  - [ ] Database queries work
  - [ ] Forms submit successfully
  - [ ] No console errors in browser DevTools

- [ ] **Backend functionality verified**
  - [ ] Health endpoint works: `curl http://localhost:3002/health`
  - [ ] API endpoints respond with correct data
  - [ ] Database connections work
  - [ ] No errors in backend logs

- [ ] **No TypeScript errors**
  ```bash
  npm run typecheck
  ```

- [ ] **Build succeeds**
  ```bash
  npm run build:all
  ```
  - [ ] Backend builds without errors
  - [ ] Frontend builds without errors
  - [ ] No build warnings (or acceptable warnings documented)

## Code Quality

- [ ] **No console.log statements in production code**
  - Check for `console.log`, `console.debug`, etc.
  - Use proper logging instead

- [ ] **No hardcoded secrets or credentials**
  - All secrets in environment variables
  - No API keys in code

- [ ] **Error handling in place**
  - API errors handled gracefully
  - User-friendly error messages
  - No unhandled promise rejections

- [ ] **Code is committed**
  ```bash
  git status
  ```
  - [ ] All changes committed
  - [ ] No uncommitted files (except .env files)

## Database

- [ ] **Migrations run (if any new migrations)**
  ```bash
  cd apps/backend
  npm run migrate
  ```

- [ ] **Database schema is up to date**
  - Verify schema matches production expectations
  - Test queries work with current schema

## Environment Variables

- [ ] **All required variables documented**
  - See `VERCEL_ENV_VARS.md` for complete list
  - Verify all variables are set in Vercel dashboard

- [ ] **Local vs Production differences noted**
  - `CORS_ORIGIN` points to production URL (not localhost)
  - `NEXTAUTH_URL` points to production URL
  - `NEXT_PUBLIC_API_BASE_URL` points to production API (if different)

## Testing

- [ ] **Manual testing completed**
  - [ ] Test critical user flows
  - [ ] Test edge cases
  - [ ] Test error scenarios
  - [ ] Test on different browsers (if applicable)

- [ ] **Automated tests pass (if any)**
  ```bash
  cd apps/backend
  npm test
  ```

## Documentation

- [ ] **README updated (if needed)**
  - New features documented
  - Breaking changes noted

- [ ] **Environment variables documented**
  - New variables added to `VERCEL_ENV_VARS.md`
  - Migration guide if variables changed

## Pre-Deployment Verification

Run the pre-deployment check script:

```bash
npm run pre-deploy
```

This will verify:
- [ ] All required environment variables are documented
- [ ] Build succeeds
- [ ] No TypeScript errors
- [ ] Tests pass (if any)

## Vercel-Specific Checks

- [ ] **Vercel project linked correctly**
  ```bash
  cat .vercel/project.json
  ```
  - Verify project ID matches expected project

- [ ] **Environment variables set in Vercel**
  - Go to Vercel Dashboard → Settings → Environment Variables
  - Compare with `VERCEL_ENV_VARS.md`
  - All required variables present

- [ ] **Build settings correct**
  - Root Directory: `apps/web` (if monorepo)
  - Build Command: `npm run build`
  - Output Directory: `.next`
  - Install Command: `npm install`

## Final Steps

- [ ] **Branch is ready**
  - [ ] Feature branch tested and ready
  - [ ] Ready to merge to main (or deploy from branch)

- [ ] **Commit message follows conventions**
  - Clear description of changes
  - References issue/ticket if applicable

- [ ] **Ready to push**
  ```bash
  git push origin <branch-name>
  ```

## Post-Deployment Verification

After deployment, verify:

- [ ] **Production site loads**
  - Visit production URL
  - No errors on initial load

- [ ] **Authentication works**
  - Can log in
  - Can log out
  - Session persists

- [ ] **API endpoints work**
  - Test key endpoints
  - Verify responses

- [ ] **Database connections work**
  - Data loads correctly
  - Queries execute successfully

- [ ] **No errors in Vercel logs**
  - Check Vercel Dashboard → Deployments → Logs
  - No critical errors

## Quick Pre-Deploy Command

Run this to check most items automatically:

```bash
npm run pre-deploy
```

This runs:
- Environment variable verification
- TypeScript type checking
- Build verification
- Test execution (if any)

## Notes

- Keep this checklist updated as requirements change
- Add project-specific items as needed
- Review before each deployment


