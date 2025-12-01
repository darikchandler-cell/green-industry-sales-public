/**
 * Health Check API Route
 * GET /api/health - Public health check endpoint
 */

import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'Revenitic Light API',
  });
}

