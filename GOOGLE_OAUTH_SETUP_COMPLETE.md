# Google OAuth Setup for Google Ads - Implementation Complete

## What's Been Implemented

✅ **OAuth API Routes**
- `/api/google-ads/oauth/authorize` - Initiates OAuth flow
- `/api/google-ads/oauth/callback` - Handles OAuth callback and token exchange
- `/api/google-ads/oauth/tokens` - Retrieves stored OAuth tokens

✅ **Updated Credentials UI**
- Added "Connect with Google" button for Google Ads credentials
- OAuth flow integration
- Automatic token handling

✅ **Secure Token Storage**
- OAuth tokens stored in encrypted cookies
- Tokens automatically merged when creating credentials
- Cookies cleared after successful credential creation

## What You Need to Provide

### 1. Google Cloud Console Setup

1. **Create OAuth 2.0 Credentials**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create/select a project
   - Enable "Google Ads API" in APIs & Services > Library
   - Go to "Credentials" > "Create Credentials" > "OAuth client ID"
   - Application type: **Web application**
   - **Authorized redirect URIs** (IMPORTANT):
     - Development: `http://localhost:3003/api/google-ads/oauth/callback`
     - Production: `https://yourdomain.com/api/google-ads/oauth/callback`
   - **Save Client ID and Client Secret**

2. **Configure OAuth Consent Screen** (if prompted)
   - User Type: Internal (workspace) or External (public)
   - App name, support email, developer contact
   - **Scopes**: Add `https://www.googleapis.com/auth/adwords`

3. **Get Developer Token**
   - Go to [Google Ads](https://ads.google.com/) > Tools & Settings > API Center
   - Apply for Developer Token (if needed - can take a few days)
   - **Save Developer Token**

### 2. Environment Variables

Add to `apps/web/.env.local`:

```bash
# Google OAuth for Google Ads
GOOGLE_ADS_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_ADS_CLIENT_SECRET=your-client-secret
GOOGLE_ADS_DEVELOPER_TOKEN=your-developer-token

# OAuth Redirect URI (optional - auto-detected from NEXTAUTH_URL)
GOOGLE_ADS_REDIRECT_URI=http://localhost:3003/api/google-ads/oauth/callback
# Or for production:
# GOOGLE_ADS_REDIRECT_URI=https://yourdomain.com/api/google-ads/oauth/callback

# Base URL (required for OAuth redirects)
NEXTAUTH_URL=http://localhost:3003  # or your production URL
```

### 3. Update Google Cloud Console Redirect URI

**CRITICAL**: Make sure the redirect URI in Google Cloud Console matches exactly:
- Development: `http://localhost:3003/api/google-ads/oauth/callback`
- Production: `https://yourdomain.com/api/google-ads/oauth/callback`

## How It Works

1. **User clicks "Connect with Google"**
   - Redirects to Google OAuth consent screen
   - User authorizes access to Google Ads API

2. **OAuth Callback**
   - Google redirects back with authorization code
   - Code exchanged for access token and refresh token
   - Tokens stored securely in encrypted cookie

3. **Complete Credential Setup**
   - User enters name, code, and developer token
   - OAuth tokens automatically merged
   - Credential created with encrypted tokens
   - OAuth cookie cleared

4. **Token Refresh**
   - Refresh tokens stored securely
   - Can be used to refresh access tokens automatically
   - (Future enhancement: auto-refresh on expiration)

## Usage

1. Navigate to **Credentials** page
2. Click **Add Credential**
3. Select **Google Ads** as provider
4. Click **"Connect with Google"** button
5. Authorize in Google OAuth flow
6. Complete the form:
   - **Name**: Display name (e.g., "Main Google Ads Account")
   - **Code**: Unique identifier (e.g., "main-google-ads")
   - **Developer Token**: Your Google Ads Developer Token
   - **Customer ID** (optional): Default customer ID
7. Click **Save**

The OAuth tokens (access token, refresh token) are automatically included!

## Benefits

✅ **Easier**: One-click Google Sign-In  
✅ **Secure**: No manual token handling  
✅ **Auto-Refresh**: Refresh tokens stored for future use  
✅ **Better UX**: Standard OAuth flow  
✅ **Manual Fallback**: Still supports manual entry if needed  

## Troubleshooting

**"OAuth not configured" error:**
- Check that `GOOGLE_ADS_CLIENT_ID` and `GOOGLE_ADS_CLIENT_SECRET` are set
- Verify environment variables are loaded (restart dev server)

**"Redirect URI mismatch" error:**
- Check redirect URI in Google Cloud Console matches exactly
- Must be: `http://localhost:3003/api/google-ads/oauth/callback` (dev) or your production URL

**"Token exchange failed" error:**
- Verify Client ID and Secret are correct
- Check that OAuth consent screen is configured
- Ensure Google Ads API is enabled in Google Cloud Console

## Next Steps

Once you have:
- ✅ Google OAuth Client ID & Secret
- ✅ Developer Token  
- ✅ Environment variables set
- ✅ Redirect URI configured in Google Cloud Console

The OAuth flow is ready to use! Just click "Connect with Google" when creating a Google Ads credential.

