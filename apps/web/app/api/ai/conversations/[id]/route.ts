/**
 * AI Conversation Messages API Route
 * GET /api/ai/conversations/[id] - Get all messages for a conversation
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../../middleware';
import { auth } from '@/lib/auth';
import { query, queryOne } from '@/lib/db';
import { logger } from '@/lib/logger';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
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

    const conversationUuid = params.id;

    // Verify conversation belongs to user
    const conversation = await queryOne<{ id: number; title: string }>(
      'SELECT id, title FROM ai_conversations WHERE uuid = $1 AND user_id = $2',
      [conversationUuid, userId]
    );

    if (!conversation) {
      return NextResponse.json(
        { success: false, error: 'Conversation not found' },
        { status: 404 }
      );
    }

    // Get all messages for this conversation
    const messages = await query<{
      id: number;
      role: string;
      question: string | null;
      response: string | null;
      sql: string | null;
      query_result: string | null;
      error: string | null;
      execution_time_ms: number | null;
      created_at: Date;
    }>(
      `SELECT 
        id,
        role,
        question,
        response,
        sql,
        query_result,
        error,
        execution_time_ms,
        created_at
      FROM ai_messages
      WHERE conversation_id = $1
      ORDER BY created_at ASC`,
      [conversation.id]
    );

    return NextResponse.json({
      success: true,
      data: {
        id: conversationUuid,
        title: conversation.title,
        messages: messages.map((msg) => ({
          id: msg.id.toString(),
          role: msg.role,
          question: msg.question,
          response: msg.response,
          sql: msg.sql,
          result: msg.query_result ? (typeof msg.query_result === 'string' ? JSON.parse(msg.query_result) : msg.query_result) : null,
          error: msg.error,
          executionTime: msg.execution_time_ms,
          timestamp: msg.created_at,
        })),
      },
    });
  } catch (error) {
    logger.error('Error fetching conversation messages', error instanceof Error ? error : undefined, {
      context: 'api.ai.conversations',
      conversationId: params.id,
    });
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch conversation',
      },
      { status: 500 }
    );
  }
}

