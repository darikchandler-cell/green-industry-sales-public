/**
 * Monthly Operational Cost API Route (by ID)
 * DELETE /api/operational-costs/[id] - Delete monthly operational cost
 */

import { NextRequest, NextResponse } from 'next/server';
import { queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const id = parseInt(params.id, 10);
    if (isNaN(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid cost ID' },
        { status: 400 }
      );
    }

    const result = await queryOne<{ id: number }>(
      `DELETE FROM monthly_operational_costs WHERE id = $1 RETURNING id`,
      [id]
    );

    if (!result) {
      return NextResponse.json(
        { success: false, error: 'Operational cost not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Operational cost deleted',
    });
  } catch (error) {
    console.error('Error deleting operational cost:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete operational cost',
      },
      { status: 500 }
    );
  }
}

