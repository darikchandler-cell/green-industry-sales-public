# AI Provider Toggle Feature ✅

## Overview

Users can now toggle between different AI providers directly in the chat interface! No need to change environment variables - just select from the dropdown.

## Features

### ✅ Provider Selector
- **Location**: Top right of chat interface (next to "Show SQL" button)
- **Options Available**:
  - 🆓 **Ollama** - Free, Local, Unlimited (default)
  - ⚡ **Groq** - Fast, 14.4k requests/day free
  - 🤗 **Hugging Face** - 1k requests/month free
  - 💬 **OpenAI** - $5 free credit
  - 🧠 **Gemini** - 1.5k requests/day free

### ✅ Smart Features
- **Preference Saved** - Your choice is saved to localStorage
- **Per-Request** - Each message uses the selected provider
- **Error Handling** - Clear messages if provider isn't configured
- **Seamless Switching** - Change providers anytime, even mid-conversation

## How to Use

1. **Open AI Chat**: Go to `/dashboard/ai-chat`
2. **Select Provider**: Click the dropdown in the top right
3. **Choose**: Pick Ollama (free, local) or Groq (fast, cloud)
4. **Chat**: Ask questions - they'll use the selected provider

## Provider Requirements

### Ollama (Recommended for Local)
- ✅ Already set up!
- ✅ No API key needed
- ✅ Unlimited usage
- ⚠️ Must be running locally: `brew services start ollama`

### Groq (Fast Cloud Option)
- ✅ API key already in `.env.local`
- ✅ Very fast responses (~100ms)
- ✅ 14,400 requests/day free
- ⚠️ Requires internet connection

### Other Providers
- **Hugging Face**: Set `HUGGINGFACE_API_KEY` in `.env.local`
- **OpenAI**: Set `OPENAI_API_KEY` in `.env.local`
- **Gemini**: Set `GEMINI_API_KEY` in `.env.local`

## Technical Details

### API Changes
- `POST /api/ai/chat` now accepts `provider` parameter
- Falls back to `AI_PROVIDER` env var if not specified
- Each provider validated before use

### Frontend Changes
- Provider selector in chat header
- Preference saved to localStorage
- Provider passed with each request
- Clear error messages for unconfigured providers

### Code Changes
- `apps/web/app/api/ai/chat/route.ts` - Accepts provider parameter
- `apps/web/lib/ai/sql-generator.ts` - Supports dynamic provider selection
- `apps/web/app/dashboard/ai-chat/AiChatClient.tsx` - Provider selector UI

## Example Usage

```typescript
// User selects "Groq" from dropdown
// Frontend sends:
{
  question: "who is my best customer",
  provider: "groq"
}

// API uses Groq to generate SQL
// Returns results using Groq's fast inference
```

## Benefits

1. **Flexibility** - Switch providers without restarting app
2. **Testing** - Compare results between providers
3. **Fallback** - If one provider fails, try another
4. **User Choice** - Let users pick based on their needs
5. **Development** - Use Ollama locally, Groq for production

## Troubleshooting

### Provider shows error
- **Ollama**: Make sure it's running (`brew services start ollama`)
- **Groq**: Check `GROQ_API_KEY` is set in `.env.local`
- **Others**: Verify API keys are configured

### Preference not saving
- Check browser localStorage is enabled
- Clear cache and try again

### Provider not in list
- Only configured providers show as options
- Add API key to `.env.local` to enable provider

## Summary

✅ **Provider toggle is live!** Users can now switch between Ollama and Groq (and other providers) with a simple dropdown. The preference is saved and both providers work seamlessly.


