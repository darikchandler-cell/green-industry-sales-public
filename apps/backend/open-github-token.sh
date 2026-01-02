#!/bin/bash
# Helper script to open GitHub token creation page

echo "🔗 Opening GitHub token creation page..."
echo ""
echo "If browser doesn't open automatically, visit:"
echo "https://github.com/settings/tokens/new"
echo ""

# Try to open in default browser
if command -v open > /dev/null; then
    # macOS
    open "https://github.com/settings/tokens/new"
elif command -v xdg-open > /dev/null; then
    # Linux
    xdg-open "https://github.com/settings/tokens/new"
elif command -v start > /dev/null; then
    # Windows
    start "https://github.com/settings/tokens/new"
else
    echo "Please manually visit: https://github.com/settings/tokens/new"
fi

echo ""
echo "📝 Instructions:"
echo "1. Note: 'Revnitic Bug Reporter'"
echo "2. Expiration: 90 days (or custom)"
echo "3. Scopes: ✅ repo"
echo "4. Click 'Generate token'"
echo "5. Copy the token (starts with ghp_)"
echo "6. Add to .env: GITHUB_TOKEN=ghp_your_token_here"
echo ""
