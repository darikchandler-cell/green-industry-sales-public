/**
 * Customers Filter Options API Route
 * GET /api/customers/filter-options - Get unique filter values
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { normalizeCountry, normalizeState } from '@/lib/utils/geographic';

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    // Get unique cities
    const cities = await query<{ value: string }>(
      `SELECT DISTINCT COALESCE(shipping_city, billing_city) as value
       FROM customers
       WHERE COALESCE(shipping_city, billing_city) IS NOT NULL
         AND COALESCE(shipping_city, billing_city) != ''
       ORDER BY value`
    );

    // Get unique states
    const states = await query<{ value: string }>(
      `SELECT DISTINCT COALESCE(shipping_state, billing_state) as value
       FROM customers
       WHERE COALESCE(shipping_state, billing_state) IS NOT NULL
         AND COALESCE(shipping_state, billing_state) != ''
       ORDER BY value`
    );

    // Get unique countries
    const countries = await query<{ value: string }>(
      `SELECT DISTINCT COALESCE(shipping_country, billing_country) as value
       FROM customers
       WHERE COALESCE(shipping_country, billing_country) IS NOT NULL
         AND COALESCE(shipping_country, billing_country) != ''
       ORDER BY value`
    );

    // Normalize and deduplicate countries and states
    const normalizedCountries = [...new Set(countries.map(c => normalizeCountry(c.value)).filter(v => v && v !== 'Unknown'))].sort();
    const normalizedStates = [...new Set(states.map(s => normalizeState(s.value)).filter(v => v && v !== 'Unknown'))].sort();
    
    return NextResponse.json({
      success: true,
      data: {
        cities: cities.map(c => c.value).filter(Boolean),
        states: normalizedStates,
        countries: normalizedCountries,
      },
    });
  } catch (error) {
    console.error('Error fetching filter options:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch filter options',
      },
      { status: 500 }
    );
  }
}

