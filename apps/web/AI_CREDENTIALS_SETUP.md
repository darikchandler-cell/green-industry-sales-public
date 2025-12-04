# AI Chat Credentials Setup

## How to Access

1. **Navigate to Settings**: Click "Settings" in the sidebar (or go to `/dashboard/settings`)
2. **Scroll down**: The "AI Chat Credentials" section is below the "Session Information" card
3. **Look for the card** with a Bot icon (🤖) and title "AI Chat Credentials"

## What You'll See

The AI Chat Credentials section includes:
- **OpenAI API Key** field
- **Groq API Key** field  
- **Hugging Face API Key** field
- **Google Gemini API Key** field
- **Save Credentials** button at the bottom

## How to Add Credentials

1. Enter your API key in the appropriate field
2. Click the eye icon to show/hide the key
3. Click "Save Credentials" button
4. You'll see a success message when saved

## Troubleshooting

### If you don't see the section:

1. **Hard refresh the page**: `Cmd+Shift+R` (Mac) or `Ctrl+Shift+R` (Windows)
2. **Check browser console** for any JavaScript errors
3. **Scroll down** on the settings page - it's below the Session Information card
4. **Restart dev server** if needed: `npm run dev`

### If the form doesn't load:

- Check browser console for errors
- Verify you're logged in
- Check network tab to see if `/api/settings/ai-credentials` is being called

## API Keys

- **OpenAI**: Get from https://platform.openai.com/api-keys
- **Groq**: Get from https://console.groq.com/
- **Hugging Face**: Get from https://huggingface.co/settings/tokens
- **Gemini**: Get from https://aistudio.google.com/app/apikey

## Security

- All keys are encrypted before storing in the database
- Keys are masked when displayed (shows `****last4`)
- Each user has their own credentials

