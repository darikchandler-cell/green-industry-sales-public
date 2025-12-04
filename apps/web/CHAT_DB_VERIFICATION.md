# Chat Database Verification

This document explains how to verify that both AI chat providers (Ollama and Groq) work correctly with the database.

## Overview

The AI chat system has been updated to:
1. ✅ Only show working providers in the UI
2. ✅ Test provider availability before showing them
3. ✅ Improved error handling for Ollama and Groq
4. ✅ Better database connection validation

## Database Connection Flow

### 1. Database Connection Check
- **Location**: `apps/web/app/api/ai/chat/route.ts` (line 30-44)
- **What it does**: Tests database connection with `SELECT 1` before processing any chat request
- **Error handling**: Returns 503 with clear error message if database is unavailable

### 2. Query Execution
- **Location**: `apps/web/lib/ai/query-executor.ts`
- **What it does**: 
  - Validates SQL queries for safety (SELECT only, no DROP/INSERT/UPDATE)
  - Executes queries with 30-second timeout
  - Returns formatted results with columns, rows, and execution time

### 3. SQL Generation
- **Location**: `apps/web/lib/ai/sql-generator.ts`
- **Providers tested**:
  - **Ollama**: Pre-flight health check, model verification, better error messages
  - **Groq**: API key validation, rate limit handling, model availability checks

## How to Test

### Manual Testing

1. **Start the development server**:
   ```bash
   cd apps/web
   npm run dev
   ```

2. **Navigate to AI Chat**:
   - Go to `/dashboard/ai-chat`
   - The provider dropdown should only show working providers

3. **Test with Ollama**:
   - Select "Ollama (Free, Local)" from dropdown
   - Ask: "How many orders do we have?"
   - Verify:
     - SQL is generated
     - Query executes successfully
     - Results are displayed

4. **Test with Groq**:
   - Select "Groq (Fast, Free Tier)" from dropdown
   - Ask: "What is our total revenue?"
   - Verify:
     - SQL is generated
     - Query executes successfully
     - Results are displayed

### Automated Testing

Run the test script (requires environment variables):

```bash
cd apps/web
# Make sure .env.local has NEON_DATABASE_URL or DATABASE_URL set
npx tsx scripts/test-chat-db.ts
```

## Provider Availability API

### Endpoint: `GET /api/ai/providers`

This endpoint checks all providers and returns their availability status:

```json
{
  "success": true,
  "providers": [
    {
      "id": "ollama",
      "name": "Ollama",
      "available": true
    },
    {
      "id": "groq",
      "name": "Groq",
      "available": true,
      "error": null
    }
  ]
}
```

**What it checks**:
- **Ollama**: Connection to local server, model availability
- **Groq**: API key validity, API connectivity
- **Hugging Face**: API key validity
- **OpenAI**: API key validity
- **Gemini**: API key validity

## Database Query Flow

```
User Question
    ↓
AI Provider (Ollama/Groq)
    ↓
SQL Generation
    ↓
SQL Validation (SELECT only, safe)
    ↓
Database Connection Check
    ↓
Query Execution (with timeout)
    ↓
Results Formatting
    ↓
Response to User
```

## Error Handling

### Database Errors
- **Connection failed**: Clear message about `NEON_DATABASE_URL`
- **Query timeout**: 30-second timeout with clear error
- **Invalid SQL**: Validation errors before execution

### Provider Errors
- **Ollama not running**: Instructions to run `ollama serve`
- **Model not installed**: Instructions to run `ollama pull <model>`
- **Groq API key invalid**: Clear message about API key
- **Rate limit exceeded**: Helpful message about limits

## Verification Checklist

- [ ] Database connection works (`SELECT 1` succeeds)
- [ ] Query executor validates SQL correctly
- [ ] Ollama generates valid SQL
- [ ] Ollama SQL executes successfully
- [ ] Groq generates valid SQL
- [ ] Groq SQL executes successfully
- [ ] Provider availability API works
- [ ] UI only shows working providers
- [ ] Error messages are clear and helpful

## Common Issues

### Database Connection Fails
- Check `NEON_DATABASE_URL` or `DATABASE_URL` is set
- Verify database is accessible
- Check network connectivity

### Ollama Not Working
- Ensure Ollama is running: `ollama serve`
- Check model is installed: `ollama pull llama3`
- Verify port 11434 is accessible

### Groq Not Working
- Check `GROQ_API_KEY` is set
- Verify API key is valid
- Check rate limits haven't been exceeded

## Files Modified

1. **`apps/web/app/api/ai/providers/route.ts`** - Provider availability checking
2. **`apps/web/app/dashboard/ai-chat/AiChatClient.tsx`** - UI updates to show only working providers
3. **`apps/web/lib/ai/sql-generator.ts`** - Improved error handling for Ollama and Groq
4. **`apps/web/lib/ai/query-executor.ts`** - Query execution with timeout
5. **`apps/web/app/api/ai/chat/route.ts`** - Database connection validation

## Summary

Both chat providers (Ollama and Groq) now have:
- ✅ Pre-flight health checks
- ✅ Better error messages
- ✅ Timeout handling
- ✅ Database connection validation
- ✅ Automatic provider filtering in UI

The system will only show providers that are actually working, making it easier for users to know which options are available.

