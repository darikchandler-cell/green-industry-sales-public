/**
 * AI Conversations API Route
 * GET /api/ai/conversations - List all conversations for the current user
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../middleware';
import { auth } from '@/lib/auth';
import { query } from '@/lib/db';
import { logger } from '@/lib/logger';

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

    // Check if tables exist first
    try {
      await query('SELECT 1 FROM ai_conversations LIMIT 1');
    } catch (tableError) {
      // Tables don't exist - return empty array
      return NextResponse.json({
        success: true,
        data: [],
        message: 'Conversation tables not found. Run migration to enable conversation history.',
      });
    }

    // Get conversations with message count
    const conversations = await query<{
      id: number;
      uuid: string;
      title: string;
      created_at: Date;
      updated_at: Date;
      message_count: number;
    }>(
      `SELECT 
        c.id,
        c.uuid,
        c.title,
        c.created_at,
        c.updated_at,
        COUNT(m.id) as message_count
      FROM ai_conversations c
      LEFT JOIN ai_messages m ON c.id = m.conversation_id
      WHERE c.user_id = $1
      GROUP BY c.id, c.uuid, c.title, c.created_at, c.updated_at
      ORDER BY c.updated_at DESC
      LIMIT 50`,
      [userId]
    );

    return NextResponse.json({
      success: true,
      data: conversations.map((conv) => ({
        id: conv.uuid,
        title: conv.title,
        createdAt: conv.created_at,
        updatedAt: conv.updated_at,
        messageCount: parseInt(conv.message_count as any),
      })),
    });
  } catch (error) {
    logger.error('Error fetching conversations', error instanceof Error ? error : undefined, {
      context: 'api.ai.conversations',
    });
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch conversations',
      },
      { status: 500 }
    );
  }
}

