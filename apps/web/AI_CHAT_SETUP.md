# AI Chat Setup Guide - Free Options

This guide explains how to set up free AI providers for the database chatbot.

## 🆓 Recommended: Ollama (Completely Free, Local)

**Best for:** Development, testing, unlimited usage

### Setup Steps:

1. **Install Ollama:**
   ```bash
   # macOS
   brew install ollama
   
   # Linux
   curl -fsSL https://ollama.com/install.sh | sh
   
   # Windows: Download from https://ollama.com/download
   ```

2. **Start Ollama:**
   ```bash
   ollama serve
   ```

3. **Download a model:**
   ```bash
   # Recommended models for SQL generation:
   ollama pull llama3          # Best balance (4.7GB)
   ollama pull codellama       # Code-focused (3.8GB)
   ollama pull mistral         # Smaller, faster (4.1GB)
   ```

4. **Configure environment:**
   ```bash
   # In your .env.local or .env
   AI_PROVIDER=ollama
   OLLAMA_URL=http://localhost:11434  # Default, can omit
   AI_CHAT_MODEL=llama3               # Optional, defaults to llama3
   ```

5. **Test it:**
   - Start your Next.js app
   - Go to the AI Chat page
   - Ask: "What are my top 10 products by sales?"

### Pros:
- ✅ Completely free, no limits
- ✅ Runs locally (privacy)
- ✅ No API keys needed
- ✅ Works offline

### Cons:
- ⚠️ Requires local installation
- ⚠️ Uses local resources (RAM/CPU)
- ⚠️ First model download is large (~4-7GB)

---

## 🚀 Groq (Fast, Free Tier)

**Best for:** Production, when you need speed

### Setup Steps:

1. **Get API Key:**
   - Go to https://console.groq.com/
   - Sign up (free)
   - Create API key

2. **Configure:**
   ```bash
   AI_PROVIDER=groq
   GROQ_API_KEY=your_groq_api_key_here
   AI_CHAT_MODEL=llama-3.1-8b-instant  # Optional
   ```

### Limits:
- ~14,400 requests/day free
- Very fast inference (~100ms)

---

## 🤗 Hugging Face (Current Setup)

**Best for:** If you're already using it

### Setup Steps:

1. **Get API Key:**
   - Go to https://huggingface.co/settings/tokens
   - Create access token

2. **Configure:**
   ```bash
   AI_PROVIDER=huggingface
   HUGGINGFACE_API_KEY=your_hf_token_here
   AI_CHAT_MODEL=meta-llama/Meta-Llama-3-8B-Instruct
   ```

### Limits:
- 1,000 requests/month free

---

## 🧠 Google Gemini (Generous Free Tier)

**Best for:** Production alternative

### Setup Steps:

1. **Get API Key:**
   - Go to https://aistudio.google.com/app/apikey
   - Create API key

2. **Configure:**
   ```bash
   AI_PROVIDER=gemini
   GEMINI_API_KEY=your_gemini_key_here
   AI_CHAT_MODEL=gemini-pro  # Optional
   ```

### Limits:
- 15 requests/minute
- 1,500 requests/day free

---

## 💬 OpenAI (Limited Free Credit)

**Best for:** Best quality, but limited free tier

### Setup Steps:

1. **Get API Key:**
   - Go to https://platform.openai.com/api-keys
   - Sign up (get $5 free credit)

2. **Configure:**
   ```bash
   AI_PROVIDER=openai
   OPENAI_API_KEY=your_openai_key_here
   AI_CHAT_MODEL=gpt-3.5-turbo  # Optional, cheaper
   ```

### Limits:
- $5 free credit (expires after 3 months)
- ~$0.002 per request (gpt-3.5-turbo)

---

## Quick Comparison

| Provider | Free Tier | Speed | Setup Difficulty | Best For |
|----------|-----------|-------|------------------|----------|
| **Ollama** | Unlimited | Medium | Easy | Development |
| **Groq** | 14.4k/day | Very Fast | Easy | Production |
| **Hugging Face** | 1k/month | Medium | Easy | Current users |
| **Gemini** | 1.5k/day | Fast | Easy | Production |
| **OpenAI** | $5 credit | Fast | Easy | Best quality |

---

## Switching Providers

Just change the `AI_PROVIDER` environment variable:

```bash
# Switch to Ollama (free, local)
AI_PROVIDER=ollama

# Switch to Groq (fast, free tier)
AI_PROVIDER=groq
GROQ_API_KEY=your_key

# Switch back to Hugging Face
AI_PROVIDER=huggingface
HUGGINGFACE_API_KEY=your_key
```

No code changes needed! The system automatically uses the configured provider.

---

## Troubleshooting

### Ollama: "Connection refused"
- Make sure Ollama is running: `ollama serve`
- Check if port 11434 is available
- Try: `curl http://localhost:11434/api/tags` to verify

### Ollama: "Model not found"
- Download the model: `ollama pull llama3`
- List available models: `ollama list`

### API Rate Limits
- Check provider dashboard for usage
- Switch to Ollama for unlimited usage
- Consider upgrading to paid tier if needed

---

## Recommendation

**For Development:** Use Ollama (completely free, no limits)

**For Production:** Use Groq (fast, generous free tier) or Gemini (good free tier)

