# Google OAuth Implementation for Google Ads Credentials

## What You Need to Provide

### 1. Google Cloud Console Setup

1. **Create OAuth 2.0 Credentials**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create/select a project
   - Enable "Google Ads API" in APIs & Services
   - Go to "Credentials" > "Create Credentials" > "OAuth client ID"
   - Application type: "Web application"
   - Authorized redirect URIs:
     - Development: `http://localhost:3003/api/auth/callback/google-ads`
     - Production: `https://yourdomain.com/api/auth/callback/google-ads`
   - **Save Client ID and Client Secret**

2. **Get Developer Token**
   - Go to [Google Ads](https://ads.google.com/) > Tools & Settings > API Center
   - Apply for Developer Token (if needed)
   - **Save Developer Token**

### 2. Environment Variables

Add to `apps/web/.env.local`:
```bash
# Google OAuth for Google Ads
GOOGLE_ADS_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_ADS_CLIENT_SECRET=your-client-secret
GOOGLE_ADS_DEVELOPER_TOKEN=your-developer-token

# Base URL (for OAuth redirects)
NEXTAUTH_URL=http://localhost:3003  # or your production URL
```

## Implementation Plan

I'll implement:

1. ✅ **OAuth API Routes** - Handle Google OAuth flow
2. ✅ **Update Credentials UI** - Add "Connect with Google" button
3. ✅ **Token Storage** - Store OAuth tokens securely
4. ✅ **Token Refresh** - Auto-refresh expired tokens
5. ✅ **Manual Fallback** - Keep manual entry as option

## Benefits

- ✅ **Easier**: One-click Google Sign-In
- ✅ **Secure**: No manual token handling
- ✅ **Auto-Refresh**: Tokens refresh automatically
- ✅ **Better UX**: Standard OAuth flow

## Next Steps

Once you provide:
- ✅ Google OAuth Client ID & Secret
- ✅ Developer Token
- ✅ Environment variables set

I'll implement the full OAuth flow!

