# ✅ Fixed! Now Restart Your Servers

## What I Fixed

✅ Added `NEXTAUTH_SECRET` to `apps/web/.env.local`
✅ Added `NEXTAUTH_URL=http://localhost:3003` to `apps/web/.env.local`
✅ Added `NEXT_PUBLIC_API_BASE_URL=http://localhost:3002` to `apps/web/.env.local`

## Next Steps: Restart Your Servers

### 1. Stop Current Servers

Press `Ctrl+C` in any terminals running:
- `npm run dev` (backend or frontend)
- Or kill the processes:

```bash
# Kill old processes
kill 4072 96082 2>/dev/null
pkill -f "next dev"
pkill -f "tsx watch"
```

### 2. Start Backend (Terminal 1)

```bash
cd apps/backend
npm run dev
```

**Expected output:**
```
API server listening on port 3002
```

### 3. Start Frontend (Terminal 2)

```bash
cd apps/web
npm run dev
```

**Expected output:**
```
▲ Next.js 14.x.x
- Local:        http://localhost:3003
```

### 4. Test It

1. **Backend Health Check:**
   ```bash
   curl http://localhost:3002/health
   ```
   Should return: `{"status":"ok","timestamp":"..."}`

2. **Frontend:**
   - Open browser: `http://localhost:3003`
   - Should now load without the NEXTAUTH_SECRET error!

## If Frontend Still Shows Error

1. **Clear Next.js cache:**
   ```bash
   cd apps/web
   rm -rf .next
   npm run dev
   ```

2. **Verify .env.local has the variables:**
   ```bash
   cd apps/web
   cat .env.local | grep NEXTAUTH
   ```
   Should show:
   ```
   NEXTAUTH_SECRET=...
   NEXTAUTH_URL=http://localhost:3003
   ```

3. **Make sure you're using the correct port:**
   - Frontend should be on **port 3003** (not 3000)
   - Backend should be on **port 3002** (not 3001)

## Quick Test Commands

```bash
# Check if servers are running
curl http://localhost:3002/health
curl http://localhost:3003

# Check what's using the ports
lsof -i :3002
lsof -i :3003
```

## You're All Set! 🎉

Once both servers are running:
- **Frontend**: http://localhost:3003
- **Backend API**: http://localhost:3002


