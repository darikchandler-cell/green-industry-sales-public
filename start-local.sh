#!/bin/bash

# Start Local Development Servers
# This script starts both backend and frontend servers locally

set -e

echo "🚀 Starting Local Development Servers..."
echo ""

# Check if .env files exist
if [ ! -f "apps/backend/.env" ]; then
    echo "⚠️  Warning: apps/backend/.env not found"
    echo "   Create it with required environment variables"
    echo ""
fi

if [ ! -f "apps/web/.env.local" ]; then
    echo "⚠️  Warning: apps/web/.env.local not found"
    echo "   Create it with required environment variables"
    echo ""
fi

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "🛑 Stopping servers..."
    kill $BACKEND_PID $FRONTEND_PID 2>/dev/null || true
    exit
}

trap cleanup SIGINT SIGTERM

# Start backend
echo "📦 Starting Backend API (port 3002)..."
cd apps/backend
npm run dev > /tmp/backend.log 2>&1 &
BACKEND_PID=$!
cd ../..

# Wait a moment for backend to start
sleep 2

# Check if backend started
if ! kill -0 $BACKEND_PID 2>/dev/null; then
    echo "❌ Backend failed to start. Check /tmp/backend.log"
    exit 1
fi

echo "✅ Backend running (PID: $BACKEND_PID)"
echo "   Logs: /tmp/backend.log"
echo ""

# Start frontend
echo "🌐 Starting Frontend (port 3003)..."
cd apps/web
npm run dev > /tmp/frontend.log 2>&1 &
FRONTEND_PID=$!
cd ../..

# Wait a moment for frontend to start
sleep 3

# Check if frontend started
if ! kill -0 $FRONTEND_PID 2>/dev/null; then
    echo "❌ Frontend failed to start. Check /tmp/frontend.log"
    kill $BACKEND_PID 2>/dev/null || true
    exit 1
fi

echo "✅ Frontend running (PID: $FRONTEND_PID)"
echo "   Logs: /tmp/frontend.log"
echo ""
echo "🎉 Both servers are running!"
echo ""
echo "📍 URLs:"
echo "   Frontend: http://localhost:3003"
echo "   Backend:  http://localhost:3002"
echo ""
echo "📋 Logs:"
echo "   Backend:  tail -f /tmp/backend.log"
echo "   Frontend: tail -f /tmp/frontend.log"
echo ""
echo "Press Ctrl+C to stop both servers"
echo ""

# Wait for user interrupt
wait


