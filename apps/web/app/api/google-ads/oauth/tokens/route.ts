/**
 * Google Ads OAuth Tokens Route
 * GET /api/google-ads/oauth/tokens - Get stored OAuth tokens (for completing credential setup)
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../../middleware';
import { decryptCredentials } from '@/lib/encryption';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const oauthDataCookie = request.cookies.get('google_ads_oauth_data');
    
    if (!oauthDataCookie?.value) {
      return NextResponse.json(
        { success: false, error: 'No OAuth data found. Please reconnect with Google.' },
        { status: 404 }
      );
    }

    // Decrypt the OAuth data
    const oauthData = await decryptCredentials(oauthDataCookie.value);
    
    // Return only what's needed (not the full tokens for security)
    return NextResponse.json({
      success: true,
      data: {
        hasTokens: !!(oauthData.accessToken && oauthData.refreshToken),
        expiresAt: oauthData.expiresAt,
        timestamp: oauthData.timestamp,
      },
    });
  } catch (error) {
    console.error('Error retrieving OAuth tokens:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to retrieve OAuth data',
      },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/google-ads/oauth/tokens - Clear stored OAuth tokens
 */
export async function DELETE(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  const response = NextResponse.json({ success: true });
  response.cookies.delete('google_ads_oauth_data');
  return response;
}

