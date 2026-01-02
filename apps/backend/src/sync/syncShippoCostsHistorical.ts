/**
 * Historical Shippo Cost Backfill
 * 
 * Backfills Shippo shipping costs for orders over a specified time period.
 * Processes in date chunks to avoid overwhelming the API.
 * 
 * Usage:
 *   npm run sync:shippo:historical -- --years 3
 *   npm run sync:shippo:historical -- --years 1 --chunk-days 30
 */

// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { loadConfig } from '../config.js';
import { initDatabase, query } from '../db.js';
import { syncShippoCostsForOrders } from './syncShippoCosts.js';
import { logger } from '../utils/logger.js';
import { sleep } from '../utils/rateLimiter.js';
import { safeParseFloat, safeParseInt } from '../utils/safeNumberParsing.js';

interface ChunkResult {
  chunkStart: Date;
  chunkEnd: Date;
  ordersUpdated: number;
  errors: number;
  durationSeconds: number;
}

interface BackfillResult {
  startTime: Date;
  endTime: Date;
  totalDurationMinutes: number;
  chunks: ChunkResult[];
  totalOrdersUpdated: number;
  totalErrors: number;
  chunksProcessed: number;
  chunksFailed: number;
}

/**
 * Backfill Shippo costs for a date range, processing in chunks
 */
async function backfillShippoCosts(
  years: number = 3,
  chunkDays: number = 30
): Promise<BackfillResult> {
  const log = logger.child({ operation: 'shippo_historical_backfill', years, chunkDays });
  const startTime = new Date();
  
  const endDate = new Date();
  const startDate = new Date();
  startDate.setFullYear(startDate.getFullYear() - years);
  
  log.info('Starting Shippo cost historical backfill', {
    years,
    startDate: startDate.toISOString(),
    endDate: endDate.toISOString(),
    chunkDays,
  });
  
  const config = loadConfig();
  initDatabase(config.databaseUrl);
  
  console.log('');
  console.log('==========================================');
  console.log('  Shippo Cost Historical Backfill');
  console.log('==========================================');
  console.log(`  Period: ${years} year(s)`);
  console.log(`  From: ${startDate.toISOString().split('T')[0]}`);
  console.log(`  To: ${endDate.toISOString().split('T')[0]}`);
  console.log(`  Chunk Size: ${chunkDays} days`);
  console.log('==========================================');
  console.log('');
  
  // Generate date chunks
  const chunks: Array<{ from: Date; to: Date }> = [];
  let currentDate = new Date(startDate);
  
  while (currentDate < endDate) {
    const chunkEnd = new Date(currentDate);
    chunkEnd.setDate(chunkEnd.getDate() + chunkDays);
    if (chunkEnd > endDate) {
      chunkEnd.setTime(endDate.getTime());
    }
    
    chunks.push({
      from: new Date(currentDate),
      to: new Date(chunkEnd),
    });
    
    currentDate = new Date(chunkEnd);
    currentDate.setDate(currentDate.getDate() + 1); // Start next chunk
  }
  
  console.log(`📅 Generated ${chunks.length} date chunks\n`);
  
  const results: ChunkResult[] = [];
  let totalOrdersUpdated = 0;
  let totalErrors = 0;
  let chunksProcessed = 0;
  let chunksFailed = 0;
  
  // Process each chunk with retry logic
  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const chunkStartTime = Date.now();
    
    console.log(`[${i + 1}/${chunks.length}] Processing ${chunk.from.toISOString().split('T')[0]} to ${chunk.to.toISOString().split('T')[0]}`);
    
    let chunkSuccess = false;
    let chunkAttempt = 0;
    const maxChunkRetries = 3;
    let chunkResult: { updated: number; errors: number } | null = null;
    
    while (!chunkSuccess && chunkAttempt < maxChunkRetries) {
      chunkAttempt++;
      
      if (chunkAttempt > 1) {
        console.log(`   🔄 Retry attempt ${chunkAttempt}/${maxChunkRetries}...`);
        await sleep(2000 * chunkAttempt); // Exponential backoff
      }
      
      try {
        chunkResult = await syncShippoCostsForOrders(undefined, {
          from: chunk.from,
          to: chunk.to,
        });
        
        totalOrdersUpdated += chunkResult.updated;
        totalErrors += chunkResult.errors;
        chunksProcessed++;
        chunkSuccess = true;
        
        const durationSeconds = (Date.now() - chunkStartTime) / 1000;
        
        results.push({
          chunkStart: chunk.from,
          chunkEnd: chunk.to,
          ordersUpdated: chunkResult.updated,
          errors: chunkResult.errors,
          durationSeconds,
        });
        
        console.log(`   ✅ Updated: ${chunkResult.updated} orders, ${chunkResult.errors} errors (${Math.round(durationSeconds)}s)`);
        
        // Small delay between chunks to be safe
        if (i < chunks.length - 1) {
          await sleep(1000); // 1 second between chunks
        }
        
      } catch (error) {
        log.error(`Chunk ${i + 1} attempt ${chunkAttempt} failed`, error as Error);
        
        if (chunkAttempt < maxChunkRetries) {
          const retryDelay = Math.min(5000 * Math.pow(2, chunkAttempt - 1), 30000);
          console.log(`   ⚠️  Attempt ${chunkAttempt} failed, retrying in ${retryDelay}ms...`);
          await sleep(retryDelay);
        } else {
          chunksFailed++;
          totalErrors++;
          console.log(`   ❌ Chunk failed after ${maxChunkRetries} attempts`);
          
          results.push({
            chunkStart: chunk.from,
            chunkEnd: chunk.to,
            ordersUpdated: 0,
            errors: 1,
            durationSeconds: (Date.now() - chunkStartTime) / 1000,
          });
          
          // Wait longer before next chunk after failure
          if (i < chunks.length - 1) {
            await sleep(10000); // 10 seconds after final failure
          }
        }
      }
    }
    
    console.log('');
  }
  
  const endTime = new Date();
  const totalDurationMinutes = (endTime.getTime() - startTime.getTime()) / (1000 * 60);
  
  const result: BackfillResult = {
    startTime,
    endTime,
    totalDurationMinutes,
    chunks: results,
    totalOrdersUpdated,
    totalErrors,
    chunksProcessed,
    chunksFailed,
  };
  
  log.info('Shippo cost historical backfill completed', {
    totalDurationMinutes: Math.round(totalDurationMinutes * 10) / 10,
    totalOrdersUpdated,
    totalErrors,
    chunksProcessed,
    chunksFailed,
  });
  
  return result;
}

function printSummary(result: BackfillResult): void {
  console.log('==========================================');
  console.log('  SHIPPO COST BACKFILL COMPLETE');
  console.log('==========================================');
  console.log('');
  console.log('📊 Summary:');
  console.log(`   Duration: ${Math.round(result.totalDurationMinutes * 10) / 10} minutes`);
  console.log(`   Chunks: ${result.chunks.length} processed (${result.chunksProcessed} succeeded, ${result.chunksFailed} failed)`);
  console.log(`   Orders Updated: ${result.totalOrdersUpdated.toLocaleString()}`);
  console.log(`   Errors: ${result.totalErrors}`);
  console.log('');
  
  if (result.chunksFailed > 0) {
    console.log('⚠️  Some chunks failed. Check logs for details.');
  }
  
  console.log('==========================================');
}

async function main() {
  const args = process.argv.slice(2);
  
  let years: number = 3;
  let chunkDays: number = 30;
  
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--years' && args[i + 1]) {
      const parsed = safeParseFloat(args[i + 1], 3);
      if (parsed <= 0) {
        console.error(`Invalid --years value: ${args[i + 1]}. Must be a positive number.`);
        process.exit(1);
      }
      years = parsed;
      i++;
    } else if (args[i] === '--chunk-days' && args[i + 1]) {
      const parsed = safeParseInt(args[i + 1], 30);
      if (parsed <= 0) {
        console.error(`Invalid --chunk-days value: ${args[i + 1]}. Must be a positive integer.`);
        process.exit(1);
      }
      chunkDays = parsed;
      i++;
    } else if (args[i] === '--help' || args[i] === '-h') {
      console.log('Usage: npm run sync:shippo:historical -- [options]');
      console.log('');
      console.log('Options:');
      console.log('  --years <n>       Number of years to backfill (default: 3)');
      console.log('  --chunk-days <n> Days per chunk (default: 30)');
      console.log('  --help, -h       Show this help');
      console.log('');
      console.log('Examples:');
      console.log('  npm run sync:shippo:historical                    # Backfill 3 years');
      console.log('  npm run sync:shippo:historical -- --years 1        # Backfill 1 year');
      console.log('  npm run sync:shippo:historical -- --chunk-days 7  # Use 7-day chunks');
      process.exit(0);
    }
  }
  
  try {
    const result = await backfillShippoCosts(years, chunkDays);
    printSummary(result);
    
    if (result.chunksFailed > 0) {
      process.exit(1);
    } else {
      process.exit(0);
    }
  } catch (error) {
    console.error('');
    console.error('❌ Shippo cost backfill failed:', error instanceof Error ? error.message : 'Unknown error');
    process.exit(1);
  }
}

main();

