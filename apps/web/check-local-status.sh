#!/bin/bash

echo "🔍 Checking Local Development Status..."
echo ""

# Check if servers are running
echo "📊 Server Status:"
if lsof -i :3003 > /dev/null 2>&1; then
    echo "  ✅ Frontend (port 3003): RUNNING"
    FRONTEND_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3003)
    echo "     HTTP Status: $FRONTEND_STATUS"
else
    echo "  ❌ Frontend (port 3003): NOT RUNNING"
fi

if lsof -i :3002 > /dev/null 2>&1; then
    echo "  ✅ Backend (port 3002): RUNNING"
    BACKEND_STATUS=$(curl -s -o /dev/null -w "%{http_code}" http://localhost:3002/health)
    echo "     HTTP Status: $BACKEND_STATUS"
else
    echo "  ❌ Backend (port 3002): NOT RUNNING"
fi

echo ""
echo "🌐 Access URLs:"
echo "  Frontend: http://localhost:3003"
echo "  Backend:  http://localhost:3002"
echo ""

# Check environment files
echo "📁 Environment Files:"
if [ -f ".env.local" ]; then
    echo "  ✅ .env.local exists"
else
    echo "  ❌ .env.local missing"
fi

# Check node_modules
echo ""
echo "📦 Dependencies:"
if [ -d "node_modules" ]; then
    echo "  ✅ node_modules exists"
else
    echo "  ❌ node_modules missing - run: npm install"
fi

echo ""
echo "💡 If servers are not running, start them with:"
echo "   npm run dev"
echo "   or from root: npm run dev:web"

