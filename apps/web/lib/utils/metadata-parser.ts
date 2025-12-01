/**
 * Metadata Parser Utilities
 * Parses JSON metadata from custom orders and sync logs
 */

export interface ParsedMetadata {
  [key: string]: any;
  raw?: string | null;
}

export function parseMetadata(metadata: string | null | undefined): ParsedMetadata {
  if (!metadata) {
    return { raw: null };
  }

  try {
    const parsed = typeof metadata === 'string' ? JSON.parse(metadata) : metadata;
    return {
      ...parsed,
      raw: typeof metadata === 'string' ? metadata : JSON.stringify(metadata),
    };
  } catch (error) {
    // If parsing fails, return as raw string
    return {
      raw: typeof metadata === 'string' ? metadata : JSON.stringify(metadata),
      parseError: 'Failed to parse JSON',
    };
  }
}

export function formatMetadataForDisplay(metadata: ParsedMetadata): string {
  if (metadata.raw && Object.keys(metadata).length === 1) {
    return metadata.raw;
  }

  // Remove raw from display
  const { raw, parseError, ...displayData } = metadata;
  
  if (Object.keys(displayData).length === 0) {
    return raw || 'No metadata';
  }

  return JSON.stringify(displayData, null, 2);
}

export function extractMetadataFields(metadata: ParsedMetadata): Array<{ key: string; value: any }> {
  const { raw, parseError, ...fields } = metadata;
  return Object.entries(fields).map(([key, value]) => ({
    key,
    value: typeof value === 'object' ? JSON.stringify(value) : String(value),
  }));
}

