/**
 * Google Ads OAuth Authorization Route
 * GET /api/google-ads/oauth/authorize - Initiate OAuth flow
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../../middleware';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const clientId = process.env.GOOGLE_ADS_CLIENT_ID;
    const redirectUri = process.env.GOOGLE_ADS_REDIRECT_URI || 
      `${process.env.NEXTAUTH_URL || 'http://localhost:3003'}/api/google-ads/oauth/callback`;

    if (!clientId) {
      return NextResponse.json(
        { success: false, error: 'Google Ads OAuth not configured. Please set GOOGLE_ADS_CLIENT_ID.' },
        { status: 500 }
      );
    }

    // Google Ads API OAuth scopes
    const scopes = [
      'https://www.googleapis.com/auth/adwords', // Full Google Ads API access
    ].join(' ');

    // Get optional parameters
    const searchParams = request.nextUrl.searchParams;
    const credentialId = searchParams.get('credentialId'); // If updating existing credential
    const state = credentialId ? `credential_${credentialId}` : 'new';

    // Build OAuth URL
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('scope', scopes);
    authUrl.searchParams.set('access_type', 'offline'); // Required to get refresh token
    authUrl.searchParams.set('prompt', 'consent'); // Force consent to get refresh token
    authUrl.searchParams.set('state', state);

    return NextResponse.json({
      success: true,
      authUrl: authUrl.toString(),
    });
  } catch (error) {
    console.error('Error generating OAuth URL:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate OAuth URL',
      },
      { status: 500 }
    );
  }
}

