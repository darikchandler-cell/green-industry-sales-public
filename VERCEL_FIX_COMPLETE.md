# Vercel Project Consolidation - COMPLETE ✅

## Actions Completed

1. ✅ **Deleted `sales-data` project** - Removed duplicate project via CLI
2. ✅ **Connected git to `revnitic-light`** - Only one project now receives deployments
3. ✅ **Configured monorepo deployment** - Added `vercel.json` to handle build from `apps/web`
4. ✅ **Verified single project** - Only `revnitic-light` exists now

## Current Status

- **Active Project**: `revnitic-light` (ID: `prj_sQ4YIWkcoykTNipdl2crrXbYxTWY`)
- **Git Repository**: `darikchandler-cell/green-industry-sales`
- **Production Domain**: `beta.revnitic.com`
- **Git Connection**: ✅ Connected and active
- **Auto-Deployments**: ✅ Enabled for `main` branch
- **Root Directory**: Configured via `vercel.json` to use `apps/web`

## Configuration

### Root `vercel.json`
```json
{
  "buildCommand": "cd apps/web && npm run build",
  "installCommand": "npm install",
  "outputDirectory": "apps/web/.next"
}
```

This configuration:
- Installs dependencies from root (handles npm workspaces)
- Builds from `apps/web` directory
- Outputs to `apps/web/.next`

### Project Structure
- `.vercel/` folder in root (linked to `revnitic-light`)
- `apps/web/.vercel/` folder (also linked, but root takes precedence for git)
- `apps/web/vercel.json` (Next.js specific settings)

## Verification

To verify everything is working:
```bash
# Check projects (should only show revnitic-light)
vercel projects ls

# Check git connection
vercel git connect  # Should show connected to revnitic-light

# Test deployment
cd apps/web
vercel --prod
```

## All Set! 🎉

- ✅ Only one project (`revnitic-light`)
- ✅ Git connected for auto-deployments
- ✅ Monorepo configured correctly
- ✅ Future commits will deploy to `revnitic-light` only


