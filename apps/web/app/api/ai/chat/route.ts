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
import { logger } from '@/lib/logger';
import { z } from 'zod';

const chatSchema = z.object({
  question: z.string().min(1).max(500),
  conversationId: z.string().optional(),
  provider: z.enum(['ollama', 'groq', 'huggingface', 'openai', 'gemini']).optional(),
});

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  // Check if AI is enabled (provider-specific checks are in generateSQL)
  // We'll validate the requested provider in generateSQL function
  // This allows users to explicitly choose providers via the UI dropdown

  // Quick database connection check
  try {
    await query('SELECT 1');
  } catch (dbError) {
    logger.error('Database connection check failed', dbError instanceof Error ? dbError : undefined, {
      context: 'api.ai.chat',
    });
    return NextResponse.json(
      {
        success: false,
        error: 'Database connection failed. Please check your NEON_DATABASE_URL environment variable.',
        details: dbError instanceof Error ? dbError.message : 'Unknown database error',
      },
      { status: 503 }
    );
  }

  try {
    const body = await request.json();
    const { question, conversationId: conversationUuid, provider: requestedProvider } = chatSchema.parse(body);

    // Use requested provider or fall back to environment default
    const effectiveProvider = requestedProvider || process.env.AI_PROVIDER || 'ollama';

    // Generate SQL from natural language
    let sqlResult;
    try {
      sqlResult = await generateSQL(question, effectiveProvider);
    } catch (error) {
      logger.error('Error generating SQL', error instanceof Error ? error : undefined, {
        context: 'api.ai.chat',
        question,
        provider: effectiveProvider,
      });
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      let userMessage = 'Failed to generate SQL query. ';
      
      // Provide helpful error messages based on provider
      if (effectiveProvider === 'ollama') {
        if (errorMessage.includes('ECONNREFUSED') || errorMessage.includes('fetch failed')) {
          userMessage += 'Ollama is not running. Please start Ollama: `ollama serve` and ensure the model is installed: `ollama pull llama3`';
        } else {
          userMessage += errorMessage;
        }
      } else {
        userMessage += errorMessage;
      }
      
      return NextResponse.json({
        success: false,
        error: userMessage,
        explanation: `AI provider: ${effectiveProvider}`,
      }, { status: 503 });
    }

    if (sqlResult.error || !sqlResult.sql) {
      return NextResponse.json({
        success: false,
        error: sqlResult.error || 'Failed to generate SQL query',
        explanation: sqlResult.explanation,
      }, { status: 503 });
    }

    // Execute the SQL query
    let queryResult;
    try {
      queryResult = await executeQuery(sqlResult.sql);
    } catch (error) {
      logger.error('Error executing SQL query', error instanceof Error ? error : undefined, {
        context: 'api.ai.chat',
        sql: sqlResult.sql,
      });
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      // Extract clean error message by removing redundant prefixes
      let cleanErrorMessage = errorMessage;
      if (cleanErrorMessage.startsWith('Database query failed: ')) {
        cleanErrorMessage = cleanErrorMessage.replace('Database query failed: ', '');
      }
      if (cleanErrorMessage.startsWith('Query failed: ')) {
        cleanErrorMessage = cleanErrorMessage.replace('Query failed: ', '');
      }
      
      // Build user-friendly error message
      let userMessage: string;
      let isSyntaxError = false;
      
      // Provide helpful error messages for specific database issues
      if (cleanErrorMessage.includes('NEON_DATABASE_URL') || cleanErrorMessage.includes('connection')) {
        userMessage = 'Database connection error. Please check your database configuration.';
      } else if (cleanErrorMessage.includes('syntax error') || cleanErrorMessage.includes('syntax error at')) {
        isSyntaxError = true;
        userMessage = 'The generated SQL query has a syntax error. This usually means the AI model generated incomplete or malformed SQL. Try rephrasing your question or switching to a different AI provider.';
      } else if (cleanErrorMessage.includes('timeout')) {
        userMessage = 'Query execution timed out. The query may be too complex or the database is under heavy load. Try simplifying your question or adding date filters.';
      } else if (cleanErrorMessage.includes('does not exist') || cleanErrorMessage.includes('relation') || cleanErrorMessage.includes('table')) {
        userMessage = 'Database schema error. A table or column referenced in the query does not exist. This may indicate the database schema has changed.';
      } else {
        // For other errors, use the clean error message without redundant prefixes
        userMessage = cleanErrorMessage;
      }
      
      return NextResponse.json({
        success: false,
        error: userMessage,
        sql: sqlResult.sql,
        explanation: sqlResult.explanation,
        errorType: isSyntaxError ? 'syntax_error' : 'execution_error',
      }, { status: 500 });
    }

    // Generate plain language response
    const response = generatePlainLanguageResponse(question, queryResult);

    // Get user ID from session
    const session = await auth();
    const userId = session?.user?.id ? parseInt(session.user.id as string) : null;

    // Save conversation and messages to database (optional - don't fail if tables don't exist)
    let savedConversationId: number | null = null;
    let savedConversationUuid: string | undefined = conversationUuid;
    
    if (userId) {
      try {
        // Check if conversation tables exist by trying a simple query
        // If tables don't exist, skip saving (migration not run yet)
        try {
          await query('SELECT 1 FROM ai_conversations LIMIT 1');
        } catch (tableError) {
          // Tables don't exist yet - skip saving conversations
          // This is fine, the chat will still work without conversation history
          logger.info('Conversation tables not found - skipping save', {
            context: 'api.ai.chat',
            action: 'save_conversation',
          });
        }

        // Get or create conversation
        const existingConversationId = conversationUuid
          ? await queryOne<{ id: number }>(
              'SELECT id FROM ai_conversations WHERE uuid = $1 AND user_id = $2',
              [conversationUuid, userId]
            )
          : null;

        if (existingConversationId) {
          savedConversationId = existingConversationId.id;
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
            savedConversationId = newConv.id;
            savedConversationUuid = newConv.uuid;
          }
        }

        // Save user message
        if (savedConversationId) {
          await query(
            `INSERT INTO ai_messages (conversation_id, role, question) 
             VALUES ($1, 'user', $2)`,
            [savedConversationId, question]
          );

          // Save assistant message
          await query(
            `INSERT INTO ai_messages (conversation_id, role, response, sql, query_result, execution_time_ms, error) 
             VALUES ($1, 'assistant', $2, $3, $4, $5, $6)`,
            [
              savedConversationId,
              response,
              sqlResult.sql,
              JSON.stringify(queryResult),
              queryResult.executionTime,
              null,
            ]
          );
        }
      } catch (error) {
        // Log error but don't fail the request - conversation saving is optional
        // The chat functionality should work even if saving fails
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        if (errorMessage.includes('does not exist') || errorMessage.includes('relation') || errorMessage.includes('table')) {
          logger.info('Conversation tables not found - chat will work without history', {
            context: 'api.ai.chat',
            action: 'save_conversation',
          });
        } else {
          logger.error('Error saving conversation (non-fatal)', error instanceof Error ? error : undefined, {
            context: 'api.ai.chat',
            action: 'save_conversation',
            errorMessage,
          });
        }
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        question,
        sql: sqlResult.sql,
        explanation: sqlResult.explanation,
        result: queryResult,
        response,
        conversationId: savedConversationUuid,
      },
    });
  } catch (error) {
    logger.error('Error in AI chat', error instanceof Error ? error : undefined, {
      context: 'api.ai.chat',
    });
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

