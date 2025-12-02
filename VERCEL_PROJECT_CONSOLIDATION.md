# Vercel Project Consolidation - Complete

## ✅ Actions Completed

1. **Disconnected git from `sales-data` project** - Removed git integration from the duplicate project
2. **Connected git to `revnitic-light` project** - All future commits will auto-deploy to the correct project
3. **Triggered redeploy** - Latest commit is now deploying to `revnitic-light`

## Current Status

- **Active Project**: `revnitic-light` (ID: `prj_sQ4YIWkcoykTNipdl2crrXbYxTWY`)
- **Git Repository**: `darikchandler-cell/green-industry-sales`
- **Production Domain**: `beta.revnitic.com`
- **Git Connection**: ✅ Connected and active
- **Auto-Deployments**: ✅ Enabled for `main` branch

## ⚠️ Build Configuration - Action Required

**IMPORTANT**: You must configure the Root Directory in Vercel Dashboard:

1. Go to: https://vercel.com/makersdarik/revnitic-light/settings/general
2. Scroll to **Root Directory** section
3. Set Root Directory to: `apps/web`
4. Click **Save**

**Why**: The monorepo structure requires Vercel to know which directory contains the Next.js app. The root `vercel.json` handles build commands, but the Root Directory setting tells Vercel where to find the app.

**Current Configuration**:
- Root `vercel.json`: Handles install (from root) and build (from apps/web)
- `apps/web/vercel.json`: Next.js specific settings
- Root Directory: **MUST BE SET IN DASHBOARD** to `apps/web`

## Remaining Tasks

### 1. Delete `sales-data` Project

The `sales-data` project should be deleted to prevent confusion. You can do this via:

**Option A: Vercel Dashboard (Recommended)**
1. Go to https://vercel.com/makersdarik/sales-data
2. Click Settings → General
3. Scroll down and click "Delete Project"
4. Confirm deletion

**Option B: Vercel CLI** (requires interactive confirmation)
```bash
cd apps/web
vercel project rm sales-data
```

**Note**: After deletion, verify that git is no longer connected to it by checking the Vercel dashboard.

### 2. Rename Project to `revnitic` (Optional)

If you want to rename `revnitic-light` to `revnitic`:

**Via Vercel Dashboard:**
1. Go to https://vercel.com/makersdarik/revnitic-light
2. Click Settings → General
3. Edit the "Project Name" field
4. Change from `revnitic-light` to `revnitic`
5. Save

**Note**: This will update the project name but URLs will remain the same unless you also update domains.

## Prevention: How to Avoid Duplicate Projects

### ✅ Best Practices

1. **Always check existing projects before creating new ones**
   ```bash
   vercel projects ls
   ```

2. **Link to existing project before connecting git**
   ```bash
   # Check current link
   cat .vercel/project.json
   
   # Link to correct project if needed
   vercel link --project revnitic-light
   ```

3. **Verify git connection before pushing**
   ```bash
   vercel git connect
   # Should show: "Connected" to the correct project
   ```

4. **Use consistent project structure**
   - Keep `.vercel` folder in the deployment root (e.g., `apps/web/.vercel`)
   - Or use root `.vercel` if deploying from monorepo root
   - Don't create multiple `.vercel` folders

### ⚠️ Warning Signs

- Multiple projects with similar names in Vercel dashboard
- Deployments going to unexpected project URLs
- Git webhooks creating deployments to wrong project
- `.vercel/project.json` pointing to different project than expected

### 🔍 Verification Commands

```bash
# Check which project is linked locally
cat .vercel/project.json

# List all projects
vercel projects ls

# Check git connection status
vercel git connect  # Will show current connection

# Verify deployment target
vercel --prod  # Should deploy to correct project
```

## Project Configuration

### Current Setup
- **Local Link**: Root directory linked to `revnitic-light`
- **Deployment Root**: `apps/web` (configured in `vercel.json`)
- **Git Branch**: `main` → Production deployments
- **Framework**: Next.js

### Environment Variables
All environment variables are configured in the `revnitic-light` project:
- `CREDENTIALS_ENCRYPTION_KEY`
- `AUTH_SECRET`
- `NEXTAUTH_SECRET`
- `NEON_DATABASE_URL`
- `AI_PROVIDER`
- `GROQ_API_KEY`

## Next Steps

1. ✅ Git is connected - future commits will auto-deploy
2. ⏳ Delete `sales-data` project (manual step via dashboard)
3. ⏳ Optional: Rename to `revnitic` if desired
4. ✅ All commits are now deploying to correct project

## Troubleshooting

If deployments still go to wrong project:
1. Check `.vercel/project.json` - should point to `revnitic-light`
2. Run `vercel link --project revnitic-light` to re-link
3. Verify git connection: `vercel git connect`
4. Check Vercel dashboard → Project → Settings → Git → should show connected repo

