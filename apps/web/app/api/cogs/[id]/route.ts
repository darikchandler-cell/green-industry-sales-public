/**
 * COGS Pricing Item API Route
 * GET /api/cogs/[id] - Get single pricing record
 * PUT /api/cogs/[id] - Update pricing (creates new version)
 * DELETE /api/cogs/[id] - Hard delete a pricing record
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { z } from 'zod';

const putSchema = z.object({
  cogsPrice: z.number().positive('Price must be positive'),
});

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const { id } = await params;
    const pricingId = parseInt(id);

    if (isNaN(pricingId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid pricing ID' },
        { status: 400 }
      );
    }

    const pricing = await queryOne<{
      id: number;
      uuid: string;
      normalizedSku: string;
      vendor: string;
      cogsPrice: number;
      effectiveFrom: Date;
      effectiveTo: Date | null;
      source: string;
      createdAt: Date;
      title: string | null;
    }>(
      `SELECT
        sp.id,
        sp.uuid,
        sp.normalized_sku as "normalizedSku",
        sp.vendor,
        sp.cogs_price as "cogsPrice",
        sp.effective_from as "effectiveFrom",
        sp.effective_to as "effectiveTo",
        sp.source,
        sp.created_at as "createdAt",
        sc.title
      FROM sku_pricing sp
      LEFT JOIN sku_catalog sc ON sc.normalized_sku = sp.normalized_sku
      WHERE sp.id = $1`,
      [pricingId]
    );

    if (!pricing) {
      return NextResponse.json(
        { success: false, error: 'Pricing record not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: pricing,
    });
  } catch (error) {
    console.error('Error fetching COGS pricing:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch COGS pricing',
      },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const { id } = await params;
    const pricingId = parseInt(id);

    if (isNaN(pricingId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid pricing ID' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { cogsPrice } = putSchema.parse(body);

    // Get existing pricing record
    const existing = await queryOne<{
      id: number;
      normalized_sku: string;
      vendor: string;
      cogs_price: number;
      effective_to: Date | null;
    }>(
      `SELECT id, normalized_sku, vendor, cogs_price, effective_to
       FROM sku_pricing
       WHERE id = $1`,
      [pricingId]
    );

    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Pricing record not found' },
        { status: 404 }
      );
    }

    // Check if record is already closed
    if (existing.effective_to && new Date(existing.effective_to) <= new Date()) {
      return NextResponse.json(
        { success: false, error: 'Cannot update a closed pricing record. This pricing has been superseded.' },
        { status: 400 }
      );
    }

    // If price is the same, no update needed
    if (existing.cogs_price === cogsPrice) {
      return NextResponse.json({
        success: true,
        data: {
          id: existing.id,
          message: 'No change - price is the same',
        },
      });
    }

    const now = new Date();

    // Close existing record
    await query(
      `UPDATE sku_pricing
       SET effective_to = $1
       WHERE id = $2`,
      [now, pricingId]
    );

    // Create new version
    const result = await query<{ id: number; uuid: string }>(
      `INSERT INTO sku_pricing (
        normalized_sku, vendor, cogs_price, effective_from, source
      ) VALUES ($1, $2, $3, $4, $5)
      RETURNING id, uuid`,
      [existing.normalized_sku, existing.vendor, cogsPrice, now, 'manual_update']
    );

    return NextResponse.json({
      success: true,
      data: {
        id: result[0].id,
        uuid: result[0].uuid,
        normalizedSku: existing.normalized_sku,
        vendor: existing.vendor,
        cogsPrice,
        effectiveFrom: now,
        previousPrice: existing.cogs_price,
        previousId: pricingId,
      },
    });
  } catch (error) {
    console.error('Error updating COGS pricing:', error);
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { success: false, error: 'Invalid request', details: error.errors },
        { status: 400 }
      );
    }
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update COGS pricing',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const { id } = await params;
    const pricingId = parseInt(id);

    if (isNaN(pricingId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid pricing ID' },
        { status: 400 }
      );
    }

    // Check if record exists
    const existing = await queryOne<{ id: number; normalized_sku: string; vendor: string }>(
      `SELECT id, normalized_sku, vendor FROM sku_pricing WHERE id = $1`,
      [pricingId]
    );

    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Pricing record not found' },
        { status: 404 }
      );
    }

    // Hard delete the pricing record
    await query(`DELETE FROM sku_pricing WHERE id = $1`, [pricingId]);

    return NextResponse.json({
      success: true,
      data: {
        id: pricingId,
        normalizedSku: existing.normalized_sku,
        vendor: existing.vendor,
        message: 'Pricing record deleted successfully',
      },
    });
  } catch (error) {
    console.error('Error deleting COGS pricing:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete COGS pricing',
      },
      { status: 500 }
    );
  }
}

