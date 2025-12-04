/**
 * Category Normalization Utility
 * 
 * Normalizes category strings for consistent matching across stores.
 * Rules:
 * - Trim whitespace
 * - Case-insensitive matching (store as normalized form)
 * - Handle common variations (e.g., "Lighting" vs "Lights" vs "Light Fixtures")
 * 
 * This works in conjunction with the category_aliases table which maps
 * raw categories from different stores to normalized categories.
 */

/**
 * Normalize a category string for storage/comparison
 * - Trim whitespace
 * - Convert to title case (first letter uppercase, rest lowercase)
 * - Remove extra spaces
 */
export function normalizeCategory(raw: string | null): string {
  if (!raw || typeof raw !== 'string') {
    return 'Uncategorized';
  }
  
  return raw
    .trim()
    .split(/\s+/)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ')
    .trim();
}

/**
 * Check if two categories match (case-insensitive, trimmed)
 */
export function categoriesMatch(cat1: string | null, cat2: string | null): boolean {
  if (!cat1 && !cat2) return true;
  if (!cat1 || !cat2) return false;
  return normalizeCategory(cat1).toLowerCase() === normalizeCategory(cat2).toLowerCase();
}


