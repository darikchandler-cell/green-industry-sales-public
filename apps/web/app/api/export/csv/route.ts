/**
 * CSV Export API Route
 * POST /api/export/csv - Export data as CSV
 */

import { NextRequest, NextResponse } from 'next/server';
import { protectAPI } from '../../middleware';

export async function POST(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const body = await request.json();
    const { data, filename, headers } = body;

    if (!data || !Array.isArray(data)) {
      return NextResponse.json(
        { success: false, error: 'Invalid data format' },
        { status: 400 }
      );
    }

    // Generate CSV
    const csvRows: string[] = [];
    
    // Add headers
    if (headers && Array.isArray(headers)) {
      csvRows.push(headers.map((h: string) => `"${String(h).replace(/"/g, '""')}"`).join(','));
    } else if (data.length > 0) {
      // Auto-generate headers from first row
      const firstRow = data[0];
      const autoHeaders = Object.keys(firstRow);
      csvRows.push(autoHeaders.map((h: string) => `"${h.replace(/"/g, '""')}"`).join(','));
    }
    
    // Add data rows
    for (const row of data) {
      const values = headers 
        ? headers.map((header: string) => {
            const value = getNestedValue(row, header);
            const stringValue = value === null || value === undefined ? '' : String(value);
            return `"${stringValue.replace(/"/g, '""')}"`;
          })
        : Object.values(row).map((value: any) => {
            const stringValue = value === null || value === undefined ? '' : String(value);
            return `"${stringValue.replace(/"/g, '""')}"`;
          });
      csvRows.push(values.join(','));
    }
    
    const csv = csvRows.join('\n');
    const csvFilename = filename || 'export.csv';

    return new NextResponse(csv, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${csvFilename}"`,
      },
    });
  } catch (error) {
    console.error('Error generating CSV:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate CSV',
      },
      { status: 500 }
    );
  }
}

function getNestedValue(obj: any, path: string): any {
  return path.split('.').reduce((current, prop) => current?.[prop], obj);
}

