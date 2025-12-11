/**
 * AI Summary API Route
 * GET /api/ai/summary - Generate AI-powered business insights summary
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../middleware';
import { logger } from '@/lib/logger';
import { z } from 'zod';

const querySchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

interface MetricsData {
  summary: {
    revenue: number;
    grossProfit: number;
    unitsSold: number;
    orders: number;
    regularOrders: number;
    customOrders: number;
  } | null;
  profitability: {
    revenue: number;
    totalRevenue: number;
    cogs: number;
    grossProfit: number;
    grossProfitPercent: number;
    netProfit: number;
    netProfitPercent: number;
    shippingCost: number;
    shippingRevenue: number;
    shippingProfit: number;
    platformFees: number;
    adSpend: number;
    roas: number;
    roi: number;
  } | null;
  comparison: {
    current: { revenue: number; orders: number; unitsSold: number; grossProfit: number };
    prior: { revenue: number; orders: number; unitsSold: number; grossProfit: number };
    changes: {
      revenue: { change: number; percent: number };
      orders: { change: number; percent: number };
      unitsSold: { change: number; percent: number };
      grossProfit: { change: number; percent: number };
    };
  } | null;
  platforms: Array<{
    platform: string;
    revenue: number;
    orders: number;
    grossProfit?: number;
    marginPercent?: number;
  }> | null;
}

async function fetchMetricsData(from: string, to: string, baseUrl: string, cookies: string): Promise<MetricsData> {
  // Forward cookies for authentication on internal API calls
  const headers: Record<string, string> = { 
    'Content-Type': 'application/json',
  };
  if (cookies) {
    headers['Cookie'] = cookies;
  }
  
  // Calculate comparison period
  const fromDate = new Date(from);
  const toDate = new Date(to);
  const daysDiff = Math.max(1, Math.ceil((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24)));
  const compareToDate = new Date(fromDate.getTime() - 24 * 60 * 60 * 1000);
  const compareFromDate = new Date(compareToDate.getTime() - (daysDiff - 1) * 24 * 60 * 60 * 1000);
  const compareFrom = compareFromDate.toISOString().split('T')[0];
  const compareTo = compareToDate.toISOString().split('T')[0];

  // Fetch all metrics in parallel
  const [summaryRes, profitabilityRes, comparisonRes, platformRes] = await Promise.allSettled([
    fetch(`${baseUrl}/api/metrics/summary?from=${from}&to=${to}`, { headers }),
    fetch(`${baseUrl}/api/metrics/profitability?from=${from}&to=${to}`, { headers }),
    fetch(`${baseUrl}/api/metrics/comparison?from=${from}&to=${to}&compareFrom=${compareFrom}&compareTo=${compareTo}`, { headers }),
    fetch(`${baseUrl}/api/metrics/platform-comparison?from=${from}&to=${to}`, { headers }),
  ]);

  const parseResponse = async <T>(result: PromiseSettledResult<Response>): Promise<T | null> => {
    if (result.status === 'rejected') return null;
    try {
      const json = await result.value.json();
      return json.success ? json.data : null;
    } catch {
      return null;
    }
  };

  return {
    summary: await parseResponse(summaryRes),
    profitability: await parseResponse(profitabilityRes),
    comparison: await parseResponse(comparisonRes),
    platforms: (await parseResponse<{ byPlatform: MetricsData['platforms'] }>(platformRes))?.byPlatform || null,
  };
}

function buildPrompt(metrics: MetricsData, from: string, to: string): string {
  const formatCurrency = (val: number) => `$${val.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  const formatPercent = (val: number) => `${val >= 0 ? '+' : ''}${val.toFixed(1)}%`;

  let context = `Business Performance Report for ${from} to ${to}\n\n`;

  if (metrics.summary) {
    context += `SALES SUMMARY:\n`;
    context += `- Total Revenue: ${formatCurrency(metrics.profitability?.totalRevenue || metrics.summary.revenue)}\n`;
    context += `- Total Orders: ${metrics.summary.orders} (${metrics.summary.regularOrders} regular, ${metrics.summary.customOrders} custom)\n`;
    context += `- Units Sold: ${metrics.summary.unitsSold}\n\n`;
  }

  if (metrics.profitability) {
    context += `PROFITABILITY:\n`;
    context += `- Gross Profit: ${formatCurrency(metrics.profitability.grossProfit)} (${metrics.profitability.grossProfitPercent.toFixed(1)}% margin)\n`;
    context += `- Net Profit: ${formatCurrency(metrics.profitability.netProfit)} (${metrics.profitability.netProfitPercent.toFixed(1)}% margin)\n`;
    context += `- COGS: ${formatCurrency(metrics.profitability.cogs)}\n`;
    context += `- Shipping: Revenue ${formatCurrency(metrics.profitability.shippingRevenue)}, Cost ${formatCurrency(metrics.profitability.shippingCost)}, Profit ${formatCurrency(metrics.profitability.shippingProfit)}\n`;
    context += `- Platform Fees: ${formatCurrency(metrics.profitability.platformFees)}\n`;
    if (metrics.profitability.adSpend > 0) {
      context += `- Ad Spend: ${formatCurrency(metrics.profitability.adSpend)}, ROAS: ${metrics.profitability.roas.toFixed(2)}x, ROI: ${metrics.profitability.roi.toFixed(1)}%\n`;
    }
    context += '\n';
  }

  if (metrics.comparison) {
    context += `PERIOD-OVER-PERIOD COMPARISON (vs prior period):\n`;
    context += `- Revenue Change: ${formatPercent(metrics.comparison.changes.revenue.percent)} (${formatCurrency(metrics.comparison.changes.revenue.change)})\n`;
    context += `- Orders Change: ${formatPercent(metrics.comparison.changes.orders.percent)} (${metrics.comparison.changes.orders.change > 0 ? '+' : ''}${metrics.comparison.changes.orders.change})\n`;
    context += `- Units Sold Change: ${formatPercent(metrics.comparison.changes.unitsSold.percent)}\n`;
    context += `- Gross Profit Change: ${formatPercent(metrics.comparison.changes.grossProfit.percent)}\n\n`;
  }

  if (metrics.platforms && metrics.platforms.length > 0) {
    context += `PLATFORM BREAKDOWN:\n`;
    metrics.platforms.forEach(p => {
      context += `- ${p.platform}: ${formatCurrency(p.revenue)} revenue, ${p.orders} orders`;
      if (p.marginPercent !== undefined) context += `, ${p.marginPercent.toFixed(1)}% margin`;
      context += '\n';
    });
  }

  return context;
}

async function generateSummaryWithOpenAI(metricsContext: string): Promise<{
  whatHappened: string;
  keyChanges: string;
  opportunities: string;
  recommendations: string;
}> {
  // Use the centralized credentials loader (checks env vars first, then database)
  const { getAPIKey } = await import('@/lib/ai/credentials-loader');
  const apiKey = await getAPIKey('openai');

  if (!apiKey) {
    throw new Error('OpenAI API key not configured. Set OPENAI_API_KEY in environment or configure in Settings > AI Credentials.');
  }

  const systemPrompt = `You are a business intelligence analyst providing executive summaries. Analyze the metrics and provide insights in a structured JSON format. Focus on growth, profitability, and actionable recommendations.

Be concise but insightful. Use specific numbers from the data. Each section should be 2-4 sentences.

Respond ONLY with valid JSON in this exact format:
{
  "whatHappened": "Summary of key business activities and results during this period...",
  "keyChanges": "Notable changes compared to the prior period, both positive and negative...",
  "opportunities": "Growth opportunities and areas showing potential...",
  "recommendations": "Specific actionable recommendations for improvement..."
}`;

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: metricsContext },
      ],
      temperature: 0.7,
      max_tokens: 800,
    }),
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const errorMessage = errorData.error?.message || response.statusText;
    throw new Error(`OpenAI API error (${response.status}): ${errorMessage}`);
  }

  const data = await response.json();
  const content = data.choices?.[0]?.message?.content?.trim();

  if (!content) {
    throw new Error('OpenAI returned empty response');
  }

  try {
    // Parse the JSON response
    const parsed = JSON.parse(content);
    return {
      whatHappened: parsed.whatHappened || 'Unable to analyze this period.',
      keyChanges: parsed.keyChanges || 'No significant changes detected.',
      opportunities: parsed.opportunities || 'Continue monitoring performance.',
      recommendations: parsed.recommendations || 'Maintain current strategies.',
    };
  } catch {
    // If JSON parsing fails, try to extract content
    logger.warn('Failed to parse OpenAI JSON response, using fallback');
    return {
      whatHappened: content.substring(0, 500),
      keyChanges: 'Unable to parse structured response.',
      opportunities: 'Please try again.',
      recommendations: 'Contact support if issue persists.',
    };
  }
}

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const { searchParams } = new URL(request.url);
    const params = querySchema.parse({
      from: searchParams.get('from'),
      to: searchParams.get('to'),
    });

    // Get base URL for internal API calls
    const protocol = request.headers.get('x-forwarded-proto') || 'http';
    const host = request.headers.get('host') || 'localhost:3000';
    const baseUrl = `${protocol}://${host}`;
    
    // Get cookies from original request to forward for authentication
    const cookies = request.headers.get('cookie') || '';

    // Fetch all metrics
    const metrics = await fetchMetricsData(params.from, params.to, baseUrl, cookies);

    // Check if we have any data
    if (!metrics.summary && !metrics.profitability) {
      return NextResponse.json({
        success: false,
        error: 'No metrics data available for the selected period.',
      }, { status: 404 });
    }

    // Build context for OpenAI
    const metricsContext = buildPrompt(metrics, params.from, params.to);

    // Generate summary with OpenAI
    const summary = await generateSummaryWithOpenAI(metricsContext);

    return NextResponse.json({
      success: true,
      data: {
        period: { from: params.from, to: params.to },
        ...summary,
      },
    });
  } catch (error) {
    logger.error('Error generating AI summary', error instanceof Error ? error : undefined, {
      context: 'api.ai.summary',
    });

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid date parameters. Use YYYY-MM-DD format.' },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate summary',
      },
      { status: 500 }
    );
  }
}

