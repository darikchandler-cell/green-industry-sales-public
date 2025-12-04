/**
 * Google Ads OAuth Callback Route
 * GET /api/google-ads/oauth/callback - Handle OAuth callback and exchange code for tokens
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { encryptCredentials } from '@/lib/encryption';
import { auth } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const code = searchParams.get('code');
    const state = searchParams.get('state');
    const error = searchParams.get('error');

    if (error) {
      return NextResponse.redirect(
        new URL(
          `/dashboard/credentials?error=${encodeURIComponent(error)}`,
          request.url
        )
      );
    }

    if (!code) {
      return NextResponse.redirect(
        new URL(
          '/dashboard/credentials?error=missing_code',
          request.url
        )
      );
    }

    const clientId = process.env.GOOGLE_ADS_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_ADS_CLIENT_SECRET;
    const developerToken = process.env.GOOGLE_ADS_DEVELOPER_TOKEN;
    const redirectUri = process.env.GOOGLE_ADS_REDIRECT_URI || 
      `${process.env.NEXTAUTH_URL || 'http://localhost:3003'}/api/google-ads/oauth/callback`;

    if (!clientId || !clientSecret || !developerToken) {
      return NextResponse.redirect(
        new URL(
          '/dashboard/credentials?error=oauth_not_configured',
          request.url
        )
      );
    }

    // Exchange authorization code for tokens
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.text();
      console.error('Token exchange failed:', errorData);
      return NextResponse.redirect(
        new URL(
          '/dashboard/credentials?error=token_exchange_failed',
          request.url
        )
      );
    }

    const tokenData = await tokenResponse.json();
    const { access_token, refresh_token, expires_in } = tokenData;

    if (!access_token || !refresh_token) {
      return NextResponse.redirect(
        new URL(
          '/dashboard/credentials?error=missing_tokens',
          request.url
        )
      );
    }

    // Get user session to get email for audit
    const session = await auth();
    const userEmail = session?.user?.email || null;

    // Determine if updating existing credential or creating new
    const isUpdate = state?.startsWith('credential_');
    const credentialId = isUpdate && state ? parseInt(state.replace('credential_', '')) : null;

    // Encrypt credentials
    const credentialsToEncrypt = {
      accessToken: access_token,
      refreshToken: refresh_token,
      clientId,
      clientSecret,
      developerToken,
      expiresAt: expires_in ? new Date(Date.now() + expires_in * 1000).toISOString() : null,
    };

    const encryptedData = await encryptCredentials(credentialsToEncrypt);

    if (isUpdate && credentialId) {
      // Update existing credential
      const existing = await queryOne<{ id: number; providerType: string }>(
        `SELECT id, provider_type as "providerType" FROM credentials WHERE id = $1`,
        [credentialId]
      );

      if (!existing || existing.providerType !== 'google-ads') {
        return NextResponse.redirect(
          new URL(
            '/dashboard/credentials?error=invalid_credential',
            request.url
          )
        );
      }

      await queryOne(
        `UPDATE credentials 
         SET encrypted_data = $1, updated_at = NOW(), created_by = $2
         WHERE id = $3
         RETURNING id`,
        [encryptedData, userEmail, credentialId]
      );

      return NextResponse.redirect(
        new URL(
          `/dashboard/credentials?success=oauth_connected&credentialId=${credentialId}`,
          request.url
        )
      );
    } else {
      // For new credentials, we need name and code from user
      // Store OAuth tokens in a temporary encrypted storage
      // We'll use a simple approach: store in a temporary table or use encrypted cookies
      // For now, redirect to credentials page - user will complete the form
      // The tokens will be stored in the credential when they save
      
      // Store tokens in encrypted session storage (using same encryption as credentials)
      const oauthData = {
        accessToken: access_token,
        refreshToken: refresh_token,
        clientId,
        clientSecret,
        developerToken,
        expiresAt: expires_in ? new Date(Date.now() + expires_in * 1000).toISOString() : null,
        timestamp: new Date().toISOString(),
      };
      
      const encryptedOAuthData = await encryptCredentials(oauthData);
      
      // Store in a temporary table (or we could use cookies/session)
      // For now, we'll use a simple approach with a temporary credentials entry
      // that gets cleaned up, or we can use the metadata field
      
      // Redirect to credentials page - user will need to complete the form
      // We'll store the encrypted OAuth data in a cookie or session
      const response = NextResponse.redirect(
        new URL(
          `/dashboard/credentials?oauth_success=1`,
          request.url
        )
      );
      
      // Store encrypted OAuth data in a secure httpOnly cookie
      // Note: In production, use a proper session store or temporary table
      response.cookies.set('google_ads_oauth_data', encryptedOAuthData, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 60 * 10, // 10 minutes
        path: '/',
      });
      
      return response;
    }
  } catch (error) {
    console.error('OAuth callback error:', error);
    return NextResponse.redirect(
      new URL(
        `/dashboard/credentials?error=${encodeURIComponent(error instanceof Error ? error.message : 'oauth_error')}`,
        request.url
      )
    );
  }
}

