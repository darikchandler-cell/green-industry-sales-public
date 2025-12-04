/**
 * SKU Parsing Utility
 * 
 * Parses SKU from line item titles, typically found at the end of the title.
 * Normalizes the extracted SKU for consistent matching.
 */

import { normalizeSku } from '../skuNormalization.js';

/**
 * Parse SKU from a line item title
 * 
 * Strategy:
 * 1. Try to extract from end of title (after last space/dash/separator)
 * 2. Try patterns: parentheses (SKU), brackets [SKU], SKU:
 * 3. Normalize extracted SKU
 * 
 * @param title - The line item title to parse
 * @returns Object with rawSku (as found) and normalizedSku (normalized), or null if not found
 */
export function parseSkuFromTitle(title: string | null | undefined): {
  rawSku: string;
  normalizedSku: string;
} | null {
  if (!title || typeof title !== 'string' || title.trim().length === 0) {
    return null;
  }

  const trimmed = title.trim();
  let rawSku: string | null = null;

  // Strategy 1: Try parentheses pattern (SKU) or [SKU]
  const parenMatch = trimmed.match(/[\(\[]([A-Z0-9\-_]+)[\)\]]/);
  if (parenMatch && parenMatch[1]) {
    rawSku = parenMatch[1];
  }

  // Strategy 2: Try SKU: pattern
  if (!rawSku) {
    const colonMatch = trimmed.match(/SKU:\s*([A-Z0-9\-_]+)/i);
    if (colonMatch && colonMatch[1]) {
      rawSku = colonMatch[1];
    }
  }

  // Strategy 3: Extract from end of title (primary strategy)
  // Look for alphanumeric pattern at the end, possibly separated by space/dash
  if (!rawSku) {
    // Try to find SKU-like pattern at the end
    // Match alphanumeric with possible dashes/underscores at the end
    const endMatch = trimmed.match(/(?:[\s\-_]+|^)([A-Z0-9][A-Z0-9\-_]{2,})$/i);
    if (endMatch && endMatch[1]) {
      const candidate = endMatch[1];
      // Only use if it looks like a SKU (at least 3 chars, mostly alphanumeric)
      if (candidate.length >= 3 && /^[A-Z0-9\-_]+$/i.test(candidate)) {
        rawSku = candidate;
      }
    }
  }

  // Strategy 4: If title is short and looks like just a SKU, use the whole thing
  if (!rawSku && trimmed.length <= 20 && /^[A-Z0-9\-_]+$/i.test(trimmed)) {
    rawSku = trimmed;
  }

  if (!rawSku) {
    return null;
  }

  // Normalize the SKU
  const normalizedSku = normalizeSku(rawSku);

  // Only return if normalization produced a valid SKU
  if (!normalizedSku || normalizedSku.length === 0) {
    return null;
  }

  return {
    rawSku,
    normalizedSku,
  };
}

