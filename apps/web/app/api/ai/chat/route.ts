/**
 * AI Chat API Route
 * POST /api/ai/chat - Chat with database using natural language
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../middleware';
import { auth } from '@/lib/auth';
import { generateSQL } from '@/lib/ai/sql-generator';
import { executeQuery, type QueryResult } from '@/lib/ai/query-executor';
import { query, queryOne } from '@/lib/db';
import { z } from 'zod';

const chatSchema = z.object({
  question: z.string().min(1).max(500),
  conversationId: z.string().optional(),
});

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  // Check if AI is enabled (provider-specific checks are in generateSQL)
  const aiProvider = process.env.AI_PROVIDER || 'ollama';
  
  // For Ollama, we just need it to be configured (no API key needed)
  // Other providers will be checked in generateSQL
  if (aiProvider !== 'ollama' && 
      !process.env.HUGGINGFACE_API_KEY && 
      !process.env.GROQ_API_KEY && 
      !process.env.OPENAI_API_KEY && 
      !process.env.GEMINI_API_KEY) {
    return NextResponse.json(
      {
        success: false,
        error: `AI chat is not configured. Set up one of: Ollama (free, local), Groq (GROQ_API_KEY), Hugging Face (HUGGINGFACE_API_KEY), OpenAI (OPENAI_API_KEY), or Gemini (GEMINI_API_KEY). See AI_CHAT_SETUP.md for details.`,
        provider: aiProvider,
      },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const { question } = chatSchema.parse(body);

    // Generate SQL from natural language
    const sqlResult = await generateSQL(question);

    if (sqlResult.error || !sqlResult.sql) {
      return NextResponse.json({
        success: false,
        error: sqlResult.error || 'Failed to generate SQL query',
        explanation: sqlResult.explanation,
      });
    }

    // Execute the SQL query
    let queryResult;
    try {
      queryResult = await executeQuery(sqlResult.sql);
    } catch (error) {
      return NextResponse.json({
        success: false,
        error: `Query execution failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        sql: sqlResult.sql,
        explanation: sqlResult.explanation,
      });
    }

    // Generate plain language response
    const response = generatePlainLanguageResponse(question, queryResult);

    // Get user ID from session
    const session = await auth();
    const userId = session?.user?.id ? parseInt(session.user.id as string) : null;

    // Save conversation and messages to database
    let conversationId: number | null = null;
    if (userId) {
      try {
        // Get or create conversation
        const bodyData = await request.json().catch(() => ({}));
        const existingConversationId = bodyData.conversationId 
          ? await queryOne<{ id: number }>(
              'SELECT id FROM ai_conversations WHERE uuid = $1 AND user_id = $2',
              [bodyData.conversationId, userId]
            )
          : null;

        if (existingConversationId) {
          conversationId = existingConversationId.id;
        } else {
          // Create new conversation with title from first question
          const title = question.length > 50 ? question.substring(0, 50) + '...' : question;
          const newConv = await queryOne<{ id: number; uuid: string }>(
            `INSERT INTO ai_conversations (user_id, title) 
             VALUES ($1, $2) 
             RETURNING id, uuid`,
            [userId, title]
          );
          if (newConv) {
            conversationId = newConv.id;
          }
        }

        // Save user message
        if (conversationId) {
          await query(
            `INSERT INTO ai_messages (conversation_id, role, question) 
             VALUES ($1, 'user', $2)`,
            [conversationId, question]
          );

          // Save assistant message
          await query(
            `INSERT INTO ai_messages (conversation_id, role, response, sql, query_result, execution_time_ms, error) 
             VALUES ($1, 'assistant', $2, $3, $4, $5, $6)`,
            [
              conversationId,
              response,
              sqlResult.sql,
              JSON.stringify(queryResult),
              queryResult.executionTime,
              null,
            ]
          );
        }
      } catch (error) {
        // Log error but don't fail the request
        console.error('Error saving conversation:', error);
      }
    }

    // Get conversation UUID if we created/used one
    let conversationUuid: string | undefined;
    if (conversationId) {
      const conv = await queryOne<{ uuid: string }>(
        'SELECT uuid FROM ai_conversations WHERE id = $1',
        [conversationId]
      );
      conversationUuid = conv?.uuid;
    }

    return NextResponse.json({
      success: true,
      data: {
        question,
        sql: sqlResult.sql,
        explanation: sqlResult.explanation,
        result: queryResult,
        response,
        conversationId: conversationUuid,
      },
    });
  } catch (error) {
    console.error('Error in AI chat:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to process chat request',
      },
      { status: 500 }
    );
  }
}

function generatePlainLanguageResponse(question: string, result: QueryResult): string {
  if (result.rowCount === 0) {
    return `I found no results for your question: "${question}"`;
  }

  // Simple response generation based on result structure
  if (result.columns.includes('revenue') || result.columns.includes('total_revenue')) {
    const total = result.rows.reduce((sum, row) => {
      const revenue = parseFloat(row.revenue || row.total_revenue || 0);
      return sum + revenue;
    }, 0);
    return `The total revenue is $${total.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  if (result.columns.includes('orders') || result.columns.includes('order_count')) {
    const total = result.rows.reduce((sum, row) => {
      return sum + parseInt(row.orders || row.order_count || 0);
    }, 0);
    return `I found ${total} order${total !== 1 ? 's' : ''}`;
  }

  if (result.rowCount === 1) {
    return `I found 1 result for your question.`;
  }

  return `I found ${result.rowCount} result${result.rowCount !== 1 ? 's' : ''} for your question.`;
}

