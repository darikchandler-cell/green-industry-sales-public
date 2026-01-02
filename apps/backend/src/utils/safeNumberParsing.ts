/**
 * Safe Number Parsing Utilities
 * 
 * Provides safe parsing functions that handle edge cases and invalid inputs
 */

/**
 * Safely parse a float value with fallback
 * @param value - Value to parse (string, number, null, undefined)
 * @param fallback - Fallback value if parsing fails (default: 0)
 * @returns Parsed number or fallback
 */
export function safeParseFloat(value: unknown, fallback: number = 0): number {
  if (typeof value === 'number') {
    return isNaN(value) ? fallback : value;
  }
  
  if (typeof value !== 'string') {
    return fallback;
  }
  
  const trimmed = value.trim();
  if (!trimmed) {
    return fallback;
  }
  
  const parsed = parseFloat(trimmed);
  return isNaN(parsed) ? fallback : parsed;
}

/**
 * Safely parse an integer value with fallback
 * @param value - Value to parse (string, number, null, undefined)
 * @param fallback - Fallback value if parsing fails (default: 0)
 * @param radix - Radix for parseInt (default: 10)
 * @returns Parsed integer or fallback
 */
export function safeParseInt(value: unknown, fallback: number = 0, radix: number = 10): number {
  if (typeof value === 'number') {
    return isNaN(value) ? fallback : Math.trunc(value);
  }
  
  if (typeof value !== 'string') {
    return fallback;
  }
  
  const trimmed = value.trim();
  if (!trimmed) {
    return fallback;
  }
  
  const parsed = parseInt(trimmed, radix);
  return isNaN(parsed) ? fallback : parsed;
}

/**
 * Safely parse a float value, returning null if invalid (instead of fallback)
 * @param value - Value to parse
 * @returns Parsed number or null if invalid
 */
export function safeParseFloatOrNull(value: unknown): number | null {
  if (typeof value === 'number') {
    return isNaN(value) ? null : value;
  }
  
  if (typeof value !== 'string') {
    return null;
  }
  
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  
  const parsed = parseFloat(trimmed);
  return isNaN(parsed) ? null : parsed;
}

/**
 * Safely parse an integer value, returning null if invalid (instead of fallback)
 * @param value - Value to parse
 * @param radix - Radix for parseInt (default: 10)
 * @returns Parsed integer or null if invalid
 */
export function safeParseIntOrNull(value: unknown, radix: number = 10): number | null {
  if (typeof value === 'number') {
    return isNaN(value) ? null : Math.trunc(value);
  }
  
  if (typeof value !== 'string') {
    return null;
  }
  
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  
  const parsed = parseInt(trimmed, radix);
  return isNaN(parsed) ? null : parsed;
}

