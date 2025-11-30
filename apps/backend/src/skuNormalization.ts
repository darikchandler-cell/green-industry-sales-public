/**
 * SKU Normalization Utility
 * 
 * Normalizes raw SKU strings to a canonical form for consistent matching.
 * Rules:
 * - Trim whitespace
 * - Convert to uppercase
 * - Remove spaces, dashes, underscores, and other non-alphanumeric characters
 * 
 * Examples:
 * - 'P2C-400' -> 'P2C400'
 * - 'p2c_400' -> 'P2C400'
 * - ' P2C400 ' -> 'P2C400'
 */

export function normalizeSku(raw: string): string {
  if (!raw || typeof raw !== 'string') {
    return '';
  }
  
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

/**
 * Check if two SKUs are equivalent after normalization
 */
export function skusMatch(sku1: string, sku2: string): boolean {
  return normalizeSku(sku1) === normalizeSku(sku2);
}

