/**
 * Shippo Store Associations API Route
 * DELETE /api/shippo/store-associations/[id] - Delete store association
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../../middleware';

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const id = parseInt(params.id);

    if (isNaN(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid association ID' },
        { status: 400 }
      );
    }

    // Verify association exists
    const association = await queryOne<{ id: number }>(
      `SELECT id FROM shippo_store_associations WHERE id = $1`,
      [id]
    );

    if (!association) {
      return NextResponse.json(
        { success: false, error: 'Association not found' },
        { status: 404 }
      );
    }

    // Delete association
    await query(
      `DELETE FROM shippo_store_associations WHERE id = $1`,
      [id]
    );

    return NextResponse.json({
      success: true,
      data: { id },
    });
  } catch (error) {
    console.error('Error deleting Shippo store association:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete store association',
      },
      { status: 500 }
    );
  }
}

