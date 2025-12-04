import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Convert text to title case while preserving acronyms
 * Examples:
 * - "miami" -> "Miami"
 * - "STEVEN WILKINS" -> "Steven Wilkins"
 * - "ASP" -> "ASP"
 * - "ASP INC" -> "ASP Inc"
 */
export function toTitleCase(text: string | null | undefined): string {
  if (!text || typeof text !== 'string') {
    return '';
  }

  // Common acronyms that should stay uppercase
  const commonAcronyms = new Set([
    'ASP', 'API', 'CEO', 'CFO', 'CTO', 'USA', 'UK', 'EU', 'GDP', 'GNP',
    'ID', 'IP', 'IT', 'UI', 'UX', 'PDF', 'HTML', 'CSS', 'JS', 'TS',
    'AI', 'ML', 'VR', 'AR', 'IoT', 'SaaS', 'PaaS', 'IaaS', 'B2B', 'B2C',
    'LLC', 'INC', 'LTD', 'CORP', 'CO', 'LP', 'LLP', 'PC', 'PA',
  ]);

  return text
    .trim()
    .split(/\s+/)
    .map((word) => {
      // Remove punctuation for checking, but preserve it
      const cleanWord = word.replace(/[^a-zA-Z0-9]/g, '');
      
      // Check if it's an acronym (all caps, 2-5 chars) or in common acronyms list
      const isAcronym = 
        (cleanWord.length >= 2 && cleanWord.length <= 5 && cleanWord === cleanWord.toUpperCase() && /^[A-Z]+$/.test(cleanWord)) ||
        commonAcronyms.has(cleanWord.toUpperCase());
      
      if (isAcronym) {
        // Preserve acronym as uppercase
        return word.toUpperCase();
      }
      
      // Convert to title case: first letter uppercase, rest lowercase
      if (cleanWord.length === 0) {
        return word; // Return punctuation-only words as-is
      }
      
      // Handle words with punctuation (e.g., "O'Brien", "St.")
      const firstChar = word[0];
      const rest = word.slice(1);
      
      // Find the first letter
      const firstLetterIndex = word.search(/[a-zA-Z]/);
      if (firstLetterIndex === -1) {
        return word; // No letters found
      }
      
      const beforeFirstLetter = word.slice(0, firstLetterIndex);
      const firstLetter = word[firstLetterIndex];
      const afterFirstLetter = word.slice(firstLetterIndex + 1);
      
      return beforeFirstLetter + 
             firstLetter.toUpperCase() + 
             afterFirstLetter.toLowerCase();
    })
    .join(' ');
}

