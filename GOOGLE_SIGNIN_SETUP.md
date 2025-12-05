# Google Sign-In & Google Ads OAuth Setup

This guide covers setting up both:
1. **Google Sign-In** - For user login authentication
2. **Google Ads OAuth** - For fetching ad spend data

Both use the same Google Cloud OAuth credentials.

## Step 1: Configure OAuth Consent Screen

1. Go to [OAuth Consent Screen](https://console.cloud.google.com/apis/credentials/consent?project=revnitic-light)
2. Select **External** (or Internal if using Google Workspace)
3. Fill in:
   - **App name**: Revnitic Light
   - **User support email**: darikchandler@gmail.com
   - **Developer contact email**: darikchandler@gmail.com
4. Click **Save and Continue**
5. Add scopes:
   - `email`
   - `profile`
   - `openid`
   - `https://www.googleapis.com/auth/adwords` (for Google Ads)
6. Click **Save and Continue**
7. Add test users if in testing mode
8. Click **Save and Continue**

## Step 2: Create OAuth 2.0 Client ID

1. Go to [Credentials](https://console.cloud.google.com/apis/credentials?project=revnitic-light)
2. Click **+ CREATE CREDENTIALS** > **OAuth client ID**
3. Application type: **Web application**
4. Name: **Revnitic Light Web**
5. **Authorized JavaScript origins**:
   - `http://localhost:3003` (development)
   - `https://your-production-domain.com` (production)
6. **Authorized redirect URIs**:
   - `http://localhost:3003/api/auth/callback/google` (Google Sign-In - dev)
   - `http://localhost:3003/api/google-ads/oauth/callback` (Google Ads - dev)
   - `https://your-production-domain.com/api/auth/callback/google` (Google Sign-In - prod)
   - `https://your-production-domain.com/api/google-ads/oauth/callback` (Google Ads - prod)
7. Click **CREATE**
8. **Save the Client ID and Client Secret**

## Step 3: Get Google Ads Developer Token

1. Go to [Google Ads](https://ads.google.com/)
2. Navigate to **Tools & Settings** > **API Center**
3. Apply for Developer Token (if not already approved)
4. Copy your Developer Token

## Step 4: Set Environment Variables

Add to `apps/web/.env.local`:

```bash
# Google OAuth (for Sign-In and Google Ads)
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-client-secret

# Google Ads specific (uses same OAuth, plus developer token)
GOOGLE_ADS_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_ADS_CLIENT_SECRET=your-client-secret
GOOGLE_ADS_DEVELOPER_TOKEN=your-developer-token

# NextAuth URL (for OAuth redirects)
NEXTAUTH_URL=http://localhost:3003
```

## Step 5: Verify Setup

1. Start the app: `cd apps/web && npm run dev`
2. Go to http://localhost:3003/login
3. Click **Continue with Google**
4. Sign in with your Google account
5. You should be redirected to the dashboard

## Features Implemented

### Google Sign-In (User Authentication)
- ✅ "Continue with Google" button on login page
- ✅ Auto-creates user account if not exists
- ✅ Links Google account to existing email if matches
- ✅ Updates last login timestamp

### Google Ads OAuth (Ad Spend Data)
- ✅ "Connect with Google" in Credentials > Google Ads
- ✅ OAuth flow for Google Ads API access
- ✅ Stores encrypted refresh tokens
- ✅ Manual entry fallback option

## Troubleshooting

**"redirect_uri_mismatch" error:**
- Check that redirect URIs in Google Cloud Console match exactly
- Include trailing slash if app uses it, or exclude if not

**"access_denied" error:**
- Check OAuth consent screen is published (or user is added as test user)
- Verify scopes are correctly configured

**User not created after Google Sign-In:**
- Check NEON_DATABASE_URL is set
- Check database connection works
- Look at server logs for errors

## Security Notes

- OAuth client secret should never be exposed client-side
- Refresh tokens are stored encrypted in the database
- Google Sign-In creates a random password hash (user can't login with password)
- Consider restricting sign-up to specific domains if needed

