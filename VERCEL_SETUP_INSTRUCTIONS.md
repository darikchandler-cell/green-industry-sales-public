# Vercel Deployment Setup - REQUIRED ACTION

## ⚠️ Critical: Configure Root Directory

The deployment is failing because the **Root Directory** must be set in Vercel project settings.

### Steps to Fix:

1. **Go to Vercel Dashboard:**
   - Visit: https://vercel.com/makersdarik/revnitic-light/settings/general

2. **Set Root Directory:**
   - Scroll down to **"Root Directory"** section
   - Enter: `apps/web`
   - Click **"Save"**

3. **Verify Build Settings:**
   - Framework Preset: **Next.js** (should auto-detect)
   - Build Command: `npm run build` (should auto-detect)
   - Output Directory: `.next` (should auto-detect)
   - Install Command: `npm install` (should auto-detect)

4. **After saving, trigger a new deployment:**
   - Either push a new commit, or
   - Go to Deployments tab and click "Redeploy"

## Why This Is Needed

This is a **monorepo** with the Next.js app in `apps/web/`. Vercel needs to know:
- Where to find the Next.js app (Root Directory: `apps/web`)
- The `apps/web/vercel.json` will handle the build configuration
- Dependencies will be installed from the root (npm workspaces)

## Alternative: If Root Directory Setting Doesn't Work

If setting Root Directory in dashboard doesn't work, we can:
1. Move `.vercel` folder to `apps/web/`
2. Link the project from `apps/web/` directory
3. Deploy from `apps/web/` instead of root

But the Root Directory setting should work and is the recommended approach.


