/**
 * Google Ads Store Association API Route
 * DELETE /api/google-ads/store-associations/[id] - Delete store association
 */

import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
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

    const result = await queryOne<{ id: number }>(
      `DELETE FROM google_ads_store_associations
       WHERE id = $1
       RETURNING id`,
      [id]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Association not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { id: result.id },
    });
  } catch (error) {
    console.error('Error deleting store association:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete store association',
      },
      { status: 500 }
    );
  }
}

