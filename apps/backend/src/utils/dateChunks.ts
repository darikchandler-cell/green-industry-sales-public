/**
 * Date Chunking Utilities
 * 
 * Generates safe date ranges for historical sync to avoid API overload.
 */

export interface DateChunk {
  from: Date;
  to: Date;
}

/**
 * Generate date chunks for safe historical sync
 */
export function generateDateChunks(
  startDate: Date,
  endDate: Date,
  chunkSizeDays: number
): DateChunk[] {
  const chunks: DateChunk[] = [];
  let current = new Date(startDate);
  
  // Ensure we're working with dates at start of day
  current.setHours(0, 0, 0, 0);
  const end = new Date(endDate);
  end.setHours(23, 59, 59, 999);
  
  while (current < end) {
    const chunkEnd = new Date(current);
    chunkEnd.setDate(chunkEnd.getDate() + chunkSizeDays);
    
    if (chunkEnd > end) {
      chunkEnd.setTime(end.getTime());
    } else {
      // Set to end of day
      chunkEnd.setHours(23, 59, 59, 999);
    }
    
    chunks.push({
      from: new Date(current),
      to: new Date(chunkEnd),
    });
    
    // Move to next day after chunk end
    current = new Date(chunkEnd);
    current.setDate(current.getDate() + 1);
    current.setHours(0, 0, 0, 0);
  }
  
  return chunks;
}

/**
 * Calculate years ago date
 */
export function yearsAgo(years: number): Date {
  const date = new Date();
  date.setFullYear(date.getFullYear() - years);
  date.setHours(0, 0, 0, 0);
  return date;
}

/**
 * Format date range for logging
 */
export function formatDateRange(chunk: DateChunk): string {
  return `${chunk.from.toISOString().split('T')[0]} to ${chunk.to.toISOString().split('T')[0]}`;
}

