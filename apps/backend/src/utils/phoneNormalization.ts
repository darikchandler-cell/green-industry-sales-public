/**
 * Phone Number Normalization Utility
 * 
 * Normalizes phone numbers by removing formatting and standardizing format.
 * Handles various formats including US, international, and formatted numbers.
 */

/**
 * Normalize a phone number by removing all formatting characters
 * and keeping only digits. Handles country codes (e.g., "+1" prefix).
 * 
 * Examples:
 * - "+1-555-123-4567" → "15551234567"
 * - "(555) 123-4567" → "5551234567"
 * - "555.123.4567" → "5551234567"
 * - "+44 20 7946 0958" → "442079460958"
 * 
 * @param phone - Phone number string (can be null or empty)
 * @returns Normalized phone number (digits only) or null if invalid/empty
 */
export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) {
    return null;
  }
  
  // Remove all non-digit characters
  const digitsOnly = phone.replace(/\D/g, '');
  
  // Return null if empty or too short (less than 7 digits is likely invalid)
  if (digitsOnly.length < 7) {
    return null;
  }
  
  // Return null if too long (more than 15 digits per ITU-T E.164 standard)
  if (digitsOnly.length > 15) {
    return null;
  }
  
  return digitsOnly;
}

