/**
 * Credentials API Route
 * GET /api/credentials - List credentials
 * POST /api/credentials - Create credential
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI, getSessionWithOrg } from '../middleware';
import { encryptCredentials, decryptCredentials } from '@/lib/encryption';
import { clearAICredentialsCache } from '@/lib/ai/credentials-loader';
import { z } from 'zod';

const querySchema = z.object({
  providerType: z.string().optional(),
  isActive: z.string().transform((val) => val === 'true').optional(),
});

const createSchema = z.object({
  providerType: z.enum(['woocommerce', 'shopify', 'walmart', 'amazon', 'shippo', 'stripe', 'google-ads', 'openai', 'groq', 'huggingface', 'gemini', 'hetzner']),
  name: z.string().min(1),
  code: z.string().min(1),
  credentials: z.record(z.unknown()),
  metadata: z.record(z.unknown()).optional().nullable(),
  isActive: z.boolean().optional().default(true),
});

const updateSchema = z.object({
  name: z.string().min(1).optional(),
  code: z.string().min(1).optional(),
  credentials: z.record(z.unknown()).optional(),
  metadata: z.record(z.unknown()).optional().nullable(),
  isActive: z.boolean().optional(),
});

export async function GET(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Get session with organization
    const session = await getSessionWithOrg();
    if (!session?.user?.organizationId) {
      return NextResponse.json(
        { success: false, error: 'No organization found for user' },
        { status: 403 }
      );
    }

    const searchParams = request.nextUrl.searchParams;
    const params = querySchema.parse(Object.fromEntries(searchParams));

    let sql = `
      SELECT 
        id, uuid, provider_type as "providerType", name, code, is_active as "isActive",
        metadata, created_at as "createdAt", updated_at as "updatedAt", created_by as "createdBy"
      FROM credentials
      WHERE organization_id = $1
    `;

    const queryParams: unknown[] = [session.user.organizationId];
    let paramIndex = 2;

    if (params.providerType) {
      sql += ` AND provider_type = $${paramIndex}`;
      queryParams.push(params.providerType);
      paramIndex++;
    }

    if (params.isActive !== undefined) {
      sql += ` AND is_active = $${paramIndex}`;
      queryParams.push(params.isActive);
      paramIndex++;
    }

    sql += ` ORDER BY provider_type, name`;

    const credentials = await query(sql, queryParams);

    return NextResponse.json({
      success: true,
      data: credentials,
    });
  } catch (error) {
    console.error('Error fetching credentials:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid query parameters', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch credentials',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  // Protect API route
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  // Parse request body once at the start (can only be read once)
  let body: { providerType?: string; code?: string } = {};
  try {
    body = await request.json();
  } catch (error) {
    return NextResponse.json(
      { success: false, error: 'Invalid request body. Expected JSON.' },
      { status: 400 }
    );
  }

  try {
    // Get session with organization
    const session = await getSessionWithOrg();
    if (!session?.user?.organizationId) {
      return NextResponse.json(
        { success: false, error: 'No organization found for user' },
        { status: 403 }
      );
    }

    const data = createSchema.parse(body);

    // Check if code already exists for this provider within the organization
    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM credentials WHERE provider_type = $1 AND code = $2 AND organization_id = $3`,
      [data.providerType, data.code, session.user.organizationId]
    );

    if (existing) {
      return NextResponse.json(
        { success: false, error: `Credential with code "${data.code}" already exists for provider "${data.providerType}"` },
        { status: 400 }
      );
    }

    // Check for duplicate credentials within organization (same baseUrl for WooCommerce, same shop for Shopify)
    if (data.providerType === 'woocommerce' && data.credentials?.baseUrl) {
      const baseUrl = (data.credentials.baseUrl as string).toLowerCase().trim().replace(/\/$/, '');
      const duplicate = await queryOne<{ id: number; code: string }>(
        `SELECT id, code FROM credentials 
         WHERE provider_type = 'woocommerce' 
           AND LOWER(TRIM(metadata->>'baseUrl')) = $1
           AND metadata->>'baseUrl' IS NOT NULL
           AND organization_id = $2`,
        [baseUrl, session.user.organizationId]
      );
      if (duplicate) {
        return NextResponse.json(
          { success: false, error: `Credentials for baseUrl "${data.credentials.baseUrl}" already exist (code: "${duplicate.code}"). Each store can only have one set of credentials.` },
          { status: 400 }
        );
      }
    } else if (data.providerType === 'shopify' && data.credentials?.shop) {
      const shop = (data.credentials.shop as string).toLowerCase().trim().replace(/\.myshopify\.com$/, '');
      const duplicate = await queryOne<{ id: number; code: string }>(
        `SELECT id, code FROM credentials 
         WHERE provider_type = 'shopify' 
           AND LOWER(TRIM(REPLACE(metadata->>'shop', '.myshopify.com', ''))) = $1
           AND metadata->>'shop' IS NOT NULL
           AND organization_id = $2`,
        [shop, session.user.organizationId]
      );
      if (duplicate) {
        return NextResponse.json(
          { success: false, error: `Credentials for shop "${data.credentials.shop}" already exist (code: "${duplicate.code}"). Each store can only have one set of credentials.` },
          { status: 400 }
        );
      }
    }

    // For Google Ads, check if OAuth tokens are available in cookies
    let credentialsToEncrypt = data.credentials;
    if (data.providerType === 'google-ads') {
      const oauthDataCookie = request.cookies.get('google_ads_oauth_data');
      if (oauthDataCookie?.value) {
        try {
          const { decryptCredentials } = await import('@/lib/encryption');
          const oauthData = await decryptCredentials(oauthDataCookie.value);
          
          // Merge OAuth tokens with provided credentials
          // OAuth provides: accessToken, refreshToken, clientId, clientSecret, developerToken
          // User provides: name, code, and optionally overrides
          credentialsToEncrypt = {
            ...oauthData,
            ...data.credentials, // User-provided values take precedence
            // Ensure we have developer token (from env or user input)
            developerToken: data.credentials.developerToken || oauthData.developerToken || process.env.GOOGLE_ADS_DEVELOPER_TOKEN,
          };
        } catch (error) {
          console.error('Error decrypting OAuth data:', error);
          // Continue with manual credentials if OAuth data is invalid
        }
      }
    }

    // Encrypt credentials
    const encryptedData = await encryptCredentials(credentialsToEncrypt);

    // Insert with organization_id
    const result = await queryOne<{ id: number; uuid: string }>(
      `INSERT INTO credentials (
        provider_type, name, code, encrypted_data, metadata, is_active, created_by, organization_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, uuid`,
      [
        data.providerType,
        data.name,
        data.code,
        encryptedData,
        data.metadata ? JSON.stringify(data.metadata) : null,
        data.isActive,
        session.user.email,
        session.user.organizationId,
      ]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Failed to create credential' },
        { status: 500 }
      );
    }

    // Clear AI credentials cache if this is an AI provider credential
    if (['openai', 'groq', 'huggingface', 'gemini'].includes(data.providerType)) {
      clearAICredentialsCache();
    }

    // Clear OAuth cookie if it was used
    const response = NextResponse.json(
      {
        success: true,
        data: {
          id: result.id,
          uuid: result.uuid,
          providerType: data.providerType,
          name: data.name,
          code: data.code,
          isActive: data.isActive,
        },
      },
      { status: 201 }
    );

    // Clear OAuth cookie after successful credential creation
    if (data.providerType === 'google-ads') {
      response.cookies.delete('google_ads_oauth_data');
    }

    return response;
  } catch (error) {
    console.error('Error creating credential:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request data', details: error.errors },
        { status: 400 }
      );
    }
    
    // Check for database constraint violations (unique constraint on provider_type + code)
    const errorMessage = error instanceof Error ? error.message : 'Failed to create credential';
    const errorString = errorMessage.toLowerCase();
    if (errorString.includes('unique') || errorString.includes('duplicate') || errorString.includes('constraint')) {
      const code = body.code || 'unknown';
      const providerType = body.providerType || 'unknown';
      return NextResponse.json(
        {
          success: false,
          error: `A credential with code "${code}" already exists for provider "${providerType}". Please use a different code.`,
        },
        { status: 400 }
      );
    }
    
    return NextResponse.json(
      {
        success: false,
        error: errorMessage,
      },
      { status: 500 }
    );
  }
}

