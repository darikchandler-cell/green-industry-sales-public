# Vercel Deployment Guide

Step-by-step guide for deploying to Vercel after local development is complete.

## Prerequisites

- [ ] Local development working (see `LOCAL_DEVELOPMENT_WORKFLOW.md`)
- [ ] Pre-deployment checklist completed (see `PRE_DEPLOYMENT_CHECKLIST.md`)
- [ ] All changes tested locally
- [ ] Code committed and ready to push

## Current Vercel Configuration

- **Project Name**: `revnitic-light`
- **Project ID**: `prj_sQ4YIWkcoykTNipdl2crrXbYxTWY`
- **Production Domain**: `beta.revnitic.com`
- **Git Repository**: `darikchandler-cell/green-industry-sales`
- **Auto-Deployments**: Enabled for `main` branch
- **Root Directory**: `apps/web` (must be set in Vercel Dashboard)

## Deployment Methods

### Method 1: Automatic Deployment (Recommended)

When you push to the `main` branch, Vercel automatically deploys:

```bash
# Make sure you're on main branch
git checkout main

# Pull latest changes
git pull origin main

# Merge your feature branch (if applicable)
git merge feature/your-feature

# Push to trigger deployment
git push origin main
```

Vercel will:
1. Detect the push via GitHub webhook
2. Build the application using `vercel.json` configuration
3. Deploy to production automatically
4. Provide deployment URL and status

**Monitor deployment:**
- Vercel Dashboard: https://vercel.com/makersdarik/revnitic-light
- Or check email notifications

### Method 2: Manual Deployment via CLI

If you need to deploy manually or to preview:

```bash
# Install Vercel CLI (if not installed)
npm install -g vercel

# Login to Vercel
vercel login

# Deploy to preview
cd apps/web
vercel

# Deploy to production
vercel --prod
```

### Method 3: Deploy from Vercel Dashboard

1. Go to https://vercel.com/makersdarik/revnitic-light
2. Click **Deployments** tab
3. Click **Redeploy** on latest deployment
4. Or click **Create Deployment** to deploy from a specific branch/commit

## Pre-Deployment Steps

### 1. Run Pre-Deployment Checks

```bash
npm run pre-deploy
```

This verifies:
- Environment variables are documented
- Build succeeds
- TypeScript checks pass
- Tests pass (if any)

### 2. Verify Environment Variables

Before deploying, ensure all required environment variables are set in Vercel:

1. Go to Vercel Dashboard → Your Project → Settings → Environment Variables
2. Compare with `VERCEL_ENV_VARS.md`
3. Add any missing variables
4. Update variables if values changed

**Important variables to check:**
- `NEON_DATABASE_URL` - Database connection
- `NEXTAUTH_SECRET` - Authentication secret
- `NEXTAUTH_URL` - Production URL (not localhost!)
- `CREDENTIALS_ENCRYPTION_KEY` - Encryption key
- `API_AUTH_TOKEN` - Backend API token (if backend is separate)
- `CORS_ORIGIN` - Production frontend URL (not localhost!)

### 3. Update Production URLs

Make sure these point to production, not localhost:

**In Vercel Environment Variables:**
- `NEXTAUTH_URL` = `https://beta.revnitic.com` (or your production URL)
- `CORS_ORIGIN` = `https://beta.revnitic.com` (or your production URL)
- `NEXT_PUBLIC_API_BASE_URL` = Your production API URL (if different from frontend)

### 4. Build Locally (Optional but Recommended)

Test the build before deploying:

```bash
npm run build:all
```

If build fails locally, it will fail on Vercel too.

## Deployment Process

### Step 1: Final Local Testing

```bash
# Start both servers
npm run dev:all

# Test all features
# - Frontend loads
# - Authentication works
# - API endpoints work
# - No console errors
```

### Step 2: Commit Changes

```bash
# Review changes
git status

# Add changes
git add .

# Commit with descriptive message
git commit -m "feat: your feature description"

# Push to feature branch first (recommended)
git push origin feature/your-branch
```

### Step 3: Merge to Main (if using feature branch)

```bash
# Switch to main
git checkout main
git pull origin main

# Merge feature branch
git merge feature/your-branch

# Push to trigger deployment
git push origin main
```

### Step 4: Monitor Deployment

1. **Check Vercel Dashboard**
   - Go to https://vercel.com/makersdarik/revnitic-light
   - Click **Deployments** tab
   - Watch build progress

2. **Check Build Logs**
   - Click on the deployment
   - Review build logs for errors
   - Check function logs if applicable

3. **Verify Deployment**
   - Wait for "Ready" status
   - Click deployment URL
   - Test the application

## Post-Deployment Verification

### 1. Check Production Site

- [ ] Site loads: https://beta.revnitic.com (or your URL)
- [ ] No errors on initial load
- [ ] All pages accessible

### 2. Test Authentication

- [ ] Can log in
- [ ] Can log out
- [ ] Session persists
- [ ] Protected routes work

### 3. Test API Endpoints

- [ ] API responds correctly
- [ ] Database queries work
- [ ] No API errors in logs

### 4. Check Vercel Logs

- [ ] No critical errors in function logs
- [ ] No database connection errors
- [ ] No authentication errors

### 5. Monitor Performance

- [ ] Page load times acceptable
- [ ] No memory leaks
- [ ] No excessive API calls

## Troubleshooting Deployment Issues

### Build Fails

**Check build logs:**
1. Go to Vercel Dashboard → Deployments
2. Click on failed deployment
3. Review build logs

**Common issues:**
- Missing environment variables
- TypeScript errors
- Missing dependencies
- Build command incorrect

**Fix:**
```bash
# Test build locally
npm run build:all

# Fix errors
# Commit fixes
# Push again
```

### Environment Variables Missing

**Symptoms:**
- App loads but features don't work
- API calls fail
- Authentication fails

**Fix:**
1. Go to Vercel Dashboard → Settings → Environment Variables
2. Add missing variables (see `VERCEL_ENV_VARS.md`)
3. Redeploy

### Database Connection Errors

**Symptoms:**
- "Cannot connect to database" errors
- Data not loading

**Fix:**
1. Verify `NEON_DATABASE_URL` is set correctly
2. Check database is accessible from Vercel
3. Verify database allows connections from Vercel IPs

### CORS Errors

**Symptoms:**
- API calls blocked
- "CORS policy" errors in console

**Fix:**
1. Verify `CORS_ORIGIN` points to production URL
2. Check backend CORS configuration
3. Ensure production URL matches exactly

## Rollback Deployment

If deployment has issues:

1. **Via Vercel Dashboard:**
   - Go to Deployments tab
   - Find previous working deployment
   - Click "..." menu → "Promote to Production"

2. **Via CLI:**
   ```bash
   vercel rollback
   ```

## Configuration Files

### Root `vercel.json`

```json
{
  "buildCommand": "cd apps/web && npm run build",
  "installCommand": "npm install",
  "outputDirectory": "apps/web/.next"
}
```

This handles:
- Installing dependencies from root (npm workspaces)
- Building from `apps/web` directory
- Outputting to `.next` directory

### Project Settings

**Root Directory**: Must be set to `apps/web` in Vercel Dashboard

**Framework**: Next.js (auto-detected)

**Build Settings**: Handled by `vercel.json`

## Best Practices

1. **Always test locally first**
   - Don't deploy untested code
   - Use `npm run verify:local` and `npm run pre-deploy`

2. **Use feature branches**
   - Develop on feature branches
   - Merge to main when ready
   - Main branch = production

3. **Monitor deployments**
   - Check build logs
   - Verify deployment success
   - Test production site after deployment

4. **Keep environment variables in sync**
   - Document all variables
   - Update Vercel when adding new ones
   - Use `VERCEL_ENV_VARS.md` as reference

5. **Use preview deployments**
   - Test on preview before production
   - Share preview URLs for review

## Quick Reference

### Deployment Commands

```bash
# Automatic (push to main)
git push origin main

# Manual preview
cd apps/web && vercel

# Manual production
cd apps/web && vercel --prod

# Check deployment status
vercel ls
```

### Useful URLs

- **Vercel Dashboard**: https://vercel.com/makersdarik/revnitic-light
- **Production Site**: https://beta.revnitic.com
- **Project Settings**: https://vercel.com/makersdarik/revnitic-light/settings

### Verification Commands

```bash
# Pre-deployment check
npm run pre-deploy

# Local verification
npm run verify:local

# Build test
npm run build:all
```

## Summary

1. **Develop locally** → Test everything works
2. **Run pre-deployment checks** → `npm run pre-deploy`
3. **Verify environment variables** → Check `VERCEL_ENV_VARS.md`
4. **Push to main** → Triggers automatic deployment
5. **Monitor deployment** → Check Vercel Dashboard
6. **Verify production** → Test the live site
7. **Monitor logs** → Check for errors

That's it! Your changes are now live. 🚀


