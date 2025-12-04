# Vercel Environment Variables Mapping

Complete mapping of local environment variables to Vercel environment variables.

## Required Variables

### Database

| Local Variable | Vercel Variable | Required | Description |
|---------------|-----------------|----------|-------------|
| `NEON_DATABASE_URL` | `NEON_DATABASE_URL` | ✅ Yes | PostgreSQL connection string |

**Local Example:**
```bash
NEON_DATABASE_URL=postgresql://user:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database?sslmode=requireser:password@host/database
```

**Vercel:** Same value - copy directly from local `.env.local`

---

### Authentication

| Local Variable | Vercel Variable | Required | Description |
|---------------|-----------------|----------|-------------|
| `NEXTAUTH_SECRET` | `NEXTAUTH_SECRET` | ✅ Yes | Secret for NextAuth session encryption |
| `NEXTAUTH_URL` | `NEXTAUTH_URL` | ✅ Yes | Production URL (NOT localhost!) |

**Local Example:**
```bash
NEXTAUTH_SECRET=your-secret-here
NEXTAUTH_URL=http://localhost:3003
```

**Vercel:**
```bash
NEXTAUTH_SECRET=your-secret-here  # Same value
NEXTAUTH_URL=https://beta.revnitic.com  # Production URL!
```

**⚠️ Important:** `NEXTAUTH_URL` must be your production URL, not `http://localhost:3003`

---

### API Configuration

| Local Variable | Vercel Variable | Required | Description |
|---------------|-----------------|----------|-------------|
| `NEXT_PUBLIC_API_BASE_URL` | `NEXT_PUBLIC_API_BASE_URL` | ⚠️ Optional | Backend API URL (if separate) |

**Local Example:**
```bash
NEXT_PUBLIC_API_BASE_URL=http://localhost:3002
```

**Vercel:**
```bash
NEXT_PUBLIC_API_BASE_URL=https://your-api-url.com  # Production API URL
```

**Note:** If backend is deployed separately, use production API URL. If using Next.js API routes, may not be needed.

---

### Encryption

| Local Variable | Vercel Variable | Required | Description |
|---------------|-----------------|----------|-------------|
| `CREDENTIALS_ENCRYPTION_KEY` | `CREDENTIALS_ENCRYPTION_KEY` | ✅ Yes | Key for encrypting sensitive credentials |

**Local Example:**
```bash
CREDENTIALS_ENCRYPTION_KEY=your-encryption-key-here
```

**Vercel:** Same value - copy directly from local `.env.local`

---

### AI Chat (Optional)

| Local Variable | Vercel Variable | Required | Description |
|---------------|-----------------|----------|-------------|
| `AI_PROVIDER` | `AI_PROVIDER` | ⚠️ Optional | AI provider: `groq`, `ollama`, `openai`, `gemini` |
| `GROQ_API_KEY` | `GROQ_API_KEY` | ⚠️ Optional | Groq API key (if using Groq) |
| `OLLAMA_BASE_URL` | `OLLAMA_BASE_URL` | ⚠️ Optional | Ollama URL (local only, won't work on Vercel) |
| `OPENAI_API_KEY` | `OPENAI_API_KEY` | ⚠️ Optional | OpenAI API key (if using OpenAI) |
| `GEMINI_API_KEY` | `GEMINI_API_KEY` | ⚠️ Optional | Google Gemini API key (if using Gemini) |
| `HUGGINGFACE_API_KEY` | `HUGGINGFACE_API_KEY` | ⚠️ Optional | HuggingFace API key (if using HuggingFace) |

**Local Example:**
```bash
AI_PROVIDER=ollama
OLLAMA_BASE_URL=http://localhost:11434
```

**Vercel:**
```bash
AI_PROVIDER=groq  # Use cloud provider, not Ollama
GROQ_API_KEY=your-groq-api-key
# OLLAMA_BASE_URL not needed (Ollama is local-only)
```

**⚠️ Important:** Ollama doesn't work on Vercel. Use a cloud provider like Groq, OpenAI, or Gemini.

---

## Backend Variables (If Backend is Separate)

If your backend is deployed separately (not as Next.js API routes), these may be needed:

| Local Variable | Vercel Variable | Required | Description |
|---------------|-----------------|----------|-------------|
| `API_AUTH_TOKEN` | `API_AUTH_TOKEN` | ⚠️ Optional | Backend API authentication token |
| `CORS_ORIGIN` | `CORS_ORIGIN` | ⚠️ Optional | Allowed CORS origin (production URL) |

**Local Example:**
```bash
API_AUTH_TOKEN=your-token-here
CORS_ORIGIN=http://localhost:3003
```

**Vercel:**
```bash
API_AUTH_TOKEN=your-token-here  # Same value
CORS_ORIGIN=https://beta.revnitic.com  # Production URL!
```

---

## Store Configuration (If Using Backend API)

These are typically stored in backend `.env`, but if needed in frontend:

| Local Variable | Vercel Variable | Required | Description |
|---------------|-----------------|----------|-------------|
| `WOOCOMMERCE_STORES_JSON` | `WOOCOMMERCE_STORES_JSON` | ⚠️ Optional | WooCommerce stores configuration |
| `SHOPIFY_STORES_JSON` | `SHOPIFY_STORES_JSON` | ⚠️ Optional | Shopify stores configuration |
| `AMAZON_STORES_JSON` | `AMAZON_STORES_JSON` | ⚠️ Optional | Amazon stores configuration |
| `WALMART_STORES_JSON` | `WALMART_STORES_JSON` | ⚠️ Optional | Walmart stores configuration |

**Note:** These are usually backend-only. Only add to Vercel if frontend needs them.

---

## Vercel-Specific Variables

These are automatically set by Vercel (don't set manually):

| Variable | Description |
|----------|-------------|
| `VERCEL` | Set to `1` when running on Vercel |
| `VERCEL_URL` | Deployment URL (e.g., `your-app.vercel.app`) |
| `VERCEL_ENV` | Environment: `production`, `preview`, or `development` |

---

## Quick Setup Checklist

### Step 1: Copy Required Variables

From `apps/web/.env.local`, copy these to Vercel:

- [ ] `NEON_DATABASE_URL`
- [ ] `NEXTAUTH_SECRET`
- [ ] `CREDENTIALS_ENCRYPTION_KEY`

### Step 2: Update Production URLs

Change these to production URLs:

- [ ] `NEXTAUTH_URL` → `https://beta.revnitic.com` (or your production URL)
- [ ] `NEXT_PUBLIC_API_BASE_URL` → Production API URL (if different)
- [ ] `CORS_ORIGIN` → Production frontend URL (if using separate backend)

### Step 3: Configure AI Chat (If Using)

- [ ] `AI_PROVIDER` → Set to cloud provider (`groq`, `openai`, `gemini`)
- [ ] `GROQ_API_KEY` → Your Groq API key (if using Groq)
- [ ] Remove `OLLAMA_BASE_URL` (doesn't work on Vercel)

### Step 4: Add Optional Variables

Add any optional variables you're using:

- [ ] `API_AUTH_TOKEN` (if using separate backend)
- [ ] `CORS_ORIGIN` (if using separate backend)
- [ ] Store configuration JSONs (if frontend needs them)

---

## Setting Variables in Vercel

### Via Dashboard

1. Go to https://vercel.com/makersdarik/revnitic-light
2. Click **Settings** → **Environment Variables**
3. Click **Add New**
4. Enter variable name and value
5. Select environments (Production, Preview, Development)
6. Click **Save**

### Via CLI

```bash
# Add a variable
vercel env add VARIABLE_NAME production

# List variables
vercel env ls

# Pull variables (for local .env.local)
vercel env pull .env.local
```

---

## Environment-Specific Values

### Production

- `NEXTAUTH_URL` = `https://beta.revnitic.com`
- `CORS_ORIGIN` = `https://beta.revnitic.com`
- `NEXT_PUBLIC_API_BASE_URL` = Production API URL

### Preview (Branch Deployments)

- `NEXTAUTH_URL` = Preview deployment URL
- `CORS_ORIGIN` = Preview deployment URL
- `NEXT_PUBLIC_API_BASE_URL` = Preview API URL (if applicable)

### Development

- Usually same as local development
- Can use localhost URLs for testing

---

## Security Notes

1. **Never commit secrets**: `.env` and `.env.local` should be in `.gitignore`
2. **Use different secrets**: Generate new secrets for production
3. **Rotate secrets regularly**: Especially `NEXTAUTH_SECRET` and `CREDENTIALS_ENCRYPTION_KEY`
4. **Limit access**: Only add variables to environments that need them

---

## Verification

After setting variables in Vercel:

1. **Redeploy** to apply changes
2. **Check logs** for any missing variable errors
3. **Test application** to verify everything works
4. **Compare with local** to ensure all variables are set

---

## Summary Table

| Category | Local File | Vercel | Notes |
|----------|-----------|--------|-------|
| Database | `apps/web/.env.local` | ✅ Required | Copy directly |
| Auth | `apps/web/.env.local` | ✅ Required | Update URL to production |
| Encryption | `apps/web/.env.local` | ✅ Required | Copy directly |
| API | `apps/web/.env.local` | ⚠️ Optional | Update to production URL |
| AI Chat | `apps/web/.env.local` | ⚠️ Optional | Use cloud provider, not Ollama |
| Backend | `apps/backend/.env` | ⚠️ Optional | Only if backend is separate |

---

## Need Help?

- Check `VERCEL_DEPLOYMENT_GUIDE.md` for deployment steps
- Check `LOCAL_DEVELOPMENT_WORKFLOW.md` for local setup
- Review Vercel Dashboard → Settings → Environment Variables


