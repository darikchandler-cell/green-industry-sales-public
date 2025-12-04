/**
 * AI Chat Credentials API Route
 * GET /api/settings/ai-credentials - Get AI chat credentials (masked)
 * POST /api/settings/ai-credentials - Update AI chat credentials
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../../middleware';
import { auth } from '@/lib/auth';
import { query, queryOne } from '@/lib/db';
import { encryptCredentials, decryptCredentials } from '@/lib/encryption';
import { clearAICredentialsCache } from '@/lib/ai/credentials-loader';
import { z } from 'zod';
import { logger } from '@/lib/logger';

const updateSchema = z.object({
  openaiApiKey: z.string().optional().nullable(),
  groqApiKey: z.string().optional().nullable(),
  huggingfaceApiKey: z.string().optional().nullable(),
  geminiApiKey: z.string().optional().nullable(),
});

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const session = await auth();
    const userId = session?.user?.id ? parseInt(session.user.id as string) : null;

    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Check if user_settings table exists
    try {
      await query('SELECT 1 FROM user_settings LIMIT 1');
    } catch (tableError) {
      // Table doesn't exist - return empty
      return NextResponse.json({
        success: true,
        data: {
          openaiApiKey: null,
          groqApiKey: null,
          huggingfaceApiKey: null,
          geminiApiKey: null,
        },
      });
    }

    // Get user settings
    const settings = await queryOne<{
      ai_credentials: string | null;
    }>(
      'SELECT ai_credentials FROM user_settings WHERE user_id = $1',
      [userId]
    );

    if (!settings || !settings.ai_credentials) {
      return NextResponse.json({
        success: true,
        data: {
          openaiApiKey: null,
          groqApiKey: null,
          huggingfaceApiKey: null,
          geminiApiKey: null,
        },
      });
    }

    // Decrypt credentials
    try {
      const decrypted = await decryptCredentials(settings.ai_credentials);
      
      // Mask API keys for security (show only last 4 characters)
      const maskKey = (key: string | null | undefined): string | null => {
        if (!key || key.length === 0) return null;
        if (key.length <= 4) return '****';
        return `****${key.slice(-4)}`;
      };

      return NextResponse.json({
        success: true,
        data: {
          openaiApiKey: maskKey(decrypted.openaiApiKey as string),
          groqApiKey: maskKey(decrypted.groqApiKey as string),
          huggingfaceApiKey: maskKey(decrypted.huggingfaceApiKey as string),
          geminiApiKey: maskKey(decrypted.geminiApiKey as string),
        },
      });
    } catch (decryptError) {
      logger.error('Error decrypting AI credentials', decryptError instanceof Error ? decryptError : undefined);
      return NextResponse.json({
        success: false,
        error: 'Failed to decrypt credentials',
      }, { status: 500 });
    }
  } catch (error) {
    logger.error('Error getting AI credentials', error instanceof Error ? error : undefined);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get credentials',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const session = await auth();
    const userId = session?.user?.id ? parseInt(session.user.id as string) : null;

    if (!userId) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { openaiApiKey, groqApiKey, huggingfaceApiKey, geminiApiKey } = updateSchema.parse(body);

    // Prepare credentials object (only include non-null values)
    const credentials: Record<string, string> = {};
    if (openaiApiKey !== null && openaiApiKey !== undefined && openaiApiKey.trim() !== '') {
      credentials.openaiApiKey = openaiApiKey.trim();
    }
    if (groqApiKey !== null && groqApiKey !== undefined && groqApiKey.trim() !== '') {
      credentials.groqApiKey = groqApiKey.trim();
    }
    if (huggingfaceApiKey !== null && huggingfaceApiKey !== undefined && huggingfaceApiKey.trim() !== '') {
      credentials.huggingfaceApiKey = huggingfaceApiKey.trim();
    }
    if (geminiApiKey !== null && geminiApiKey !== undefined && geminiApiKey.trim() !== '') {
      credentials.geminiApiKey = geminiApiKey.trim();
    }

    // Encrypt credentials
    const encrypted = await encryptCredentials(credentials);

    // Check if user_settings table exists, create if not
    try {
      await query('SELECT 1 FROM user_settings LIMIT 1');
    } catch (tableError) {
      // Create table if it doesn't exist
      await query(`
        CREATE TABLE IF NOT EXISTS user_settings (
          id SERIAL PRIMARY KEY,
          user_id INTEGER NOT NULL UNIQUE,
          ai_credentials TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);
    }

    // Upsert user settings
    await query(
      `INSERT INTO user_settings (user_id, ai_credentials, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (user_id)
       DO UPDATE SET ai_credentials = $2, updated_at = NOW()`,
      [userId, encrypted]
    );

    // Clear cache so new credentials are loaded
    clearAICredentialsCache();

    // Also update environment variables for immediate use (for server-side)
    // Note: This won't persist after server restart, but allows immediate use
    if (credentials.openaiApiKey) process.env.OPENAI_API_KEY = credentials.openaiApiKey;
    if (credentials.groqApiKey) process.env.GROQ_API_KEY = credentials.groqApiKey;
    if (credentials.huggingfaceApiKey) process.env.HUGGINGFACE_API_KEY = credentials.huggingfaceApiKey;
    if (credentials.geminiApiKey) process.env.GEMINI_API_KEY = credentials.geminiApiKey;

    return NextResponse.json({
      success: true,
      message: 'AI credentials updated successfully',
    });
  } catch (error) {
    logger.error('Error updating AI credentials', error instanceof Error ? error : undefined);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update credentials',
      },
      { status: 500 }
    );
  }
}

