/**
 * Phone Number Formatting Utility
 * 
 * Formats phone numbers consistently with international format detection
 */

/**
 * Cleans a phone number by removing all non-digit characters except +
 */
function cleanPhoneNumber(phone: string): string {
  if (!phone) return '';
  
  // Remove all non-digit characters except +
  return phone.replace(/[^\d+]/g, '');
}

/**
 * Detects if a phone number is in international format
 * International format: starts with + followed by country code
 */
function isInternationalFormat(phone: string): boolean {
  const cleaned = cleanPhoneNumber(phone);
  return cleaned.startsWith('+') && cleaned.length >= 10;
}

/**
 * Detects country code from phone number
 * Returns country code (1-3 digits) or null
 */
function detectCountryCode(phone: string): string | null {
  const cleaned = cleanPhoneNumber(phone);
  
  if (!cleaned.startsWith('+')) {
    return null;
  }
  
  // Remove the +
  const digits = cleaned.slice(1);
  
  // Common country codes
  // US/Canada: 1
  // UK: 44
  // Australia: 61
  // Germany: 49
  // France: 33
  // etc.
  
  // Try 1-digit country code (US/Canada)
  if (digits.length >= 11 && digits.startsWith('1')) {
    return '1';
  }
  
  // Try 2-digit country codes
  const twoDigit = digits.substring(0, 2);
  const commonTwoDigit = ['44', '61', '49', '33', '39', '34', '31', '32', '41', '43', '45', '46', '47', '48', '51', '52', '53', '54', '55', '56', '57', '58', '60', '62', '63', '64', '65', '66', '81', '82', '84', '86', '90', '91', '92', '93', '94', '95', '98', '20', '27'];
  if (commonTwoDigit.includes(twoDigit) && digits.length >= 10) {
    return twoDigit;
  }
  
  // Try 3-digit country codes (Africa, Caribbean, etc.)
  const threeDigitCountry = digits.substring(0, 3);
  const commonThreeDigit = ['254', '255', '256', '251', '234', '233', '237', '225', '221', '212', '213', '216', '218', '263', '260', '261', '265', '267', '268', '269', '353', '354', '355', '356', '357', '358', '359', '370', '371', '372', '373', '374', '375', '376', '377', '378', '380', '381', '382', '383', '385', '386', '387', '389', '420', '421', '423', '852', '853', '855', '856', '880', '886', '960', '961', '962', '963', '964', '965', '966', '967', '968', '970', '971', '972', '973', '974', '975', '976', '977', '992', '993', '994', '995', '996', '998'];
  if (commonThreeDigit.includes(threeDigitCountry) && digits.length >= 9) {
    return threeDigitCountry;
  }
  
  // Try 3-digit country codes (less common)
  const threeDigit = digits.substring(0, 3);
  if (digits.length >= 11 && ['1242', '1246', '1264', '1268', '1284', '1340', '1345', '1441', '1473', '1649', '1664', '1670', '1671', '1684', '1721', '1758', '1767', '1784', '1787', '1809', '1829', '1849', '1868', '1869', '1876', '1939'].includes(threeDigit)) {
    return threeDigit;
  }
  
  return null;
}

/**
 * Formats a US/Canada phone number: +1 555-123-4567
 */
function formatUSCanada(phone: string): string {
  const cleaned = cleanPhoneNumber(phone);
  let digits = cleaned;
  
  // Remove country code if present
  if (cleaned.startsWith('+1') || cleaned.startsWith('1')) {
    digits = cleaned.replace(/^\+?1/, '');
  }
  
  // Should have 10 digits
  if (digits.length !== 10) {
    return phone; // Return original if invalid
  }
  
  // Format: +1 555-123-4567
  return `+1 ${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
}

/**
 * Formats an international phone number
 */
function formatInternational(phone: string, countryCode: string): string {
  const cleaned = cleanPhoneNumber(phone);
  let digits = cleaned;
  
  // Remove + and country code
  if (cleaned.startsWith('+')) {
    digits = cleaned.slice(1);
  }
  
  // Remove country code
  if (digits.startsWith(countryCode)) {
    digits = digits.slice(countryCode.length);
  }
  
  // Format based on country code
  switch (countryCode) {
    case '44': // UK
      if (digits.length === 10) {
        return `+44 ${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
      }
      break;
    case '61': // Australia
      if (digits.length === 9) {
        return `+61 ${digits.slice(0, 1)} ${digits.slice(1, 5)} ${digits.slice(5)}`;
      } else if (digits.length === 10) {
        return `+61 ${digits.slice(0, 2)} ${digits.slice(2, 6)} ${digits.slice(6)}`;
      }
      break;
    case '49': // Germany
      if (digits.length >= 9 && digits.length <= 11) {
        // Format: +49 30 12345678
        return `+49 ${digits.slice(0, 2)} ${digits.slice(2)}`;
      }
      break;
    case '33': // France
      if (digits.length === 9) {
        return `+33 ${digits.slice(0, 1)} ${digits.slice(1, 3)} ${digits.slice(3, 5)} ${digits.slice(5, 7)} ${digits.slice(7)}`;
      }
      break;
    default:
      // Generic international format: +CC XXX-XXX-XXXX
      if (digits.length >= 7 && digits.length <= 15) {
        // Group digits in chunks of 3
        const chunks: string[] = [];
        let remaining = digits;
        
        while (remaining.length > 0) {
          if (remaining.length > 3) {
            chunks.push(remaining.slice(0, 3));
            remaining = remaining.slice(3);
          } else {
            chunks.push(remaining);
            remaining = '';
          }
        }
        
        return `+${countryCode} ${chunks.join('-')}`;
      }
  }
  
  // Fallback: return with country code prefix and dashes
  if (digits.length >= 6) {
    const chunks: string[] = [];
    let remaining = digits;
    while (remaining.length > 0) {
      if (remaining.length > 3) {
        chunks.push(remaining.slice(0, 3));
        remaining = remaining.slice(3);
      } else {
        chunks.push(remaining);
        remaining = '';
      }
    }
    return `+${countryCode} ${chunks.join('-')}`;
  }
  return `+${countryCode} ${digits}`;
}

/**
 * Formats a phone number consistently
 * 
 * @param phone - Raw phone number string
 * @returns Formatted phone number or original if formatting fails
 */
export function formatPhoneNumber(phone: string | null | undefined): string {
  if (!phone || !phone.trim()) {
    return '';
  }
  
  const cleaned = cleanPhoneNumber(phone);
  
  // If empty after cleaning, return original
  if (!cleaned || cleaned.length < 10) {
    return phone;
  }
  
  // Check if it's international format
  if (isInternationalFormat(cleaned)) {
    const countryCode = detectCountryCode(cleaned);
    
    if (countryCode === '1') {
      // US/Canada format
      return formatUSCanada(cleaned);
    } else if (countryCode) {
      // Other international format
      return formatInternational(cleaned, countryCode);
    }
  }
  
  // Assume US/Canada if 10-11 digits without country code
  if (cleaned.length === 10 || (cleaned.length === 11 && cleaned.startsWith('1'))) {
    return formatUSCanada(cleaned);
  }
  
  // If it has + but we couldn't detect country code, try to format generically
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1);
    if (digits.length >= 10 && digits.length <= 15) {
      // Try to detect country code by length and first digits
      if (digits.startsWith('1') && digits.length === 11) {
        return formatUSCanada(cleaned);
      }
      // Generic international format with dashes
      // Try to guess country code (1-3 digits) and format rest
      let countryCode = '';
      let nationalNumber = digits;
      
      if (digits.length === 12 && /^[2-9]/.test(digits)) {
        // Likely 3-digit country code
        countryCode = digits.slice(0, 3);
        nationalNumber = digits.slice(3);
      } else if (digits.length === 11 && /^[2-9]/.test(digits)) {
        // Likely 2-digit country code
        countryCode = digits.slice(0, 2);
        nationalNumber = digits.slice(2);
      } else {
        countryCode = digits.slice(0, 2);
        nationalNumber = digits.slice(2);
      }
      
      // Format national number with dashes every 3 digits
      const chunks: string[] = [];
      let remaining = nationalNumber;
      while (remaining.length > 0) {
        if (remaining.length > 3) {
          chunks.push(remaining.slice(0, 3));
          remaining = remaining.slice(3);
        } else {
          chunks.push(remaining);
          remaining = '';
        }
      }
      return `+${countryCode} ${chunks.join('-')}`;
    }
  }
  
  // Handle numbers without + prefix but with enough digits (assume needs country code)
  if (cleaned.length >= 9 && cleaned.length <= 15 && !cleaned.startsWith('+')) {
    // Try to format with dashes
    const chunks: string[] = [];
    let remaining = cleaned;
    while (remaining.length > 0) {
      if (remaining.length > 3) {
        chunks.push(remaining.slice(0, 3));
        remaining = remaining.slice(3);
      } else {
        chunks.push(remaining);
        remaining = '';
      }
    }
    return `+${chunks.join('-')}`;
  }
  
  // Return original if we can't format it
  return phone;
}

/**
 * Gets a clickable tel: link for a phone number
 */
export function getPhoneLink(phone: string | null | undefined): string | null {
  if (!phone) return null;
  
  const cleaned = cleanPhoneNumber(phone);
  if (!cleaned || cleaned.length < 10) return null;
  
  // Remove + for tel: link (some systems prefer it, some don't)
  // We'll keep it for international numbers
  return `tel:${cleaned}`;
}

