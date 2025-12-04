# Google OAuth Setup for Google Ads Credentials

This guide explains how to set up Google OAuth for Google Ads credentials, allowing users to authenticate with Google instead of manually entering tokens.

## What You Need

### 1. Google Cloud Console Setup

1. **Create/Select a Google Cloud Project**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select an existing one
   - Note your Project ID

2. **Enable Google Ads API**
   - Navigate to "APIs & Services" > "Library"
   - Search for "Google Ads API"
   - Click "Enable"

3. **Create OAuth 2.0 Credentials**
   - Go to "APIs & Services" > "Credentials"
   - Click "Create Credentials" > "OAuth client ID"
   - If prompted, configure OAuth consent screen first:
     - User Type: Internal (for workspace) or External (for public)
     - App name, support email, developer contact
     - Scopes: Add `https://www.googleapis.com/auth/adwords`
   - Application type: "Web application"
   - Name: "Sales Data App" (or your app name)
   - Authorized redirect URIs:
     - `http://localhost:3000/api/auth/callback/google` (development)
     - `https://yourdomain.com/api/auth/callback/google` (production)
   - Click "Create"
   - **Save the Client ID and Client Secret** - you'll need these

4. **Get Developer Token**
   - Go to [Google Ads](https://ads.google.com/)
   - Navigate to "Tools & Settings" > "API Center"
   - Apply for a Developer Token (if you don't have one)
   - This can take a few days for approval
   - **Save your Developer Token**

### 2. Environment Variables

Add these to your `.env.local` (frontend) and `.env` (backend):

```bash
# Google OAuth
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret

# Google Ads API
GOOGLE_ADS_DEVELOPER_TOKEN=your-developer-token

# OAuth Redirect (automatically set, but can override)
NEXTAUTH_URL=http://localhost:3000  # or your production URL
```

### 3. Required Scopes

The OAuth flow will request these scopes:
- `https://www.googleapis.com/auth/adwords` - Full access to Google Ads API
- `openid` - Basic profile info
- `email` - User email

## Implementation Plan

The implementation will:

1. **Add Google Provider to NextAuth** - For user authentication
2. **Create OAuth Flow for Google Ads** - Separate flow specifically for Google Ads API
3. **Update Credentials UI** - Add "Connect with Google" button
4. **Store OAuth Tokens** - Securely store access/refresh tokens in credentials table
5. **Auto-refresh Tokens** - Automatically refresh expired tokens

## Benefits

✅ **Easier Setup**: Users just click "Connect with Google"  
✅ **More Secure**: No manual token handling  
✅ **Auto-Refresh**: Tokens refresh automatically  
✅ **Better UX**: Standard OAuth flow users are familiar with  

## Next Steps

Once you have:
- ✅ Google Cloud Project
- ✅ OAuth 2.0 Client ID & Secret
- ✅ Developer Token
- ✅ Environment variables set

I can implement the OAuth flow integration.

