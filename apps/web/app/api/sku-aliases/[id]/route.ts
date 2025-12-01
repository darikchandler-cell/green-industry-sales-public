/**
 * SKU Alias API Route
 * DELETE /api/sku-aliases/[id] - Delete a SKU alias
 */

import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { protectAPI } from '../../middleware';

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const aliasId = parseInt(params.id);
    if (isNaN(aliasId)) {
      return NextResponse.json(
        { success: false, error: 'Invalid alias ID' },
        { status: 400 }
      );
    }

    await query(`DELETE FROM sku_aliases WHERE id = $1`, [aliasId]);

    return NextResponse.json({
      success: true,
    });
  } catch (error) {
    console.error('Error deleting SKU alias:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete SKU alias',
      },
      { status: 500 }
    );
  }
}

