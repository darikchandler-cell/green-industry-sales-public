/**
 * COGS Pricing Import from CSV
 * 
 * Imports vendor-specific COGS pricing from "Master Pricing - Working.csv"
 * Normalizes SKUs, finds lowest price per vendor, and stores with date ranges.
 * Applies 5% reduction for 2020-2024 orders.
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

import { parse } from 'csv-parse/sync';
import { readFileSync } from 'fs';
import { join } from 'path';
import { loadConfig } from '../config.js';
import { initDatabase, upsertSKUCatalog, upsertSKUAlias, createSyncLog, updateSyncLog, insertSkuPricing } from '../db.js';
import { normalizeSku } from '../skuNormalization.js';
import { logger } from '../utils/logger.js';
import { DatabaseError } from '../utils/errors.js';

const log = logger.child({ operation: 'cogs_import' });

// Vendor column mappings from CSV
const VENDOR_COLUMNS = [
  { name: 'Ewing', column: 'EwingCOGS' },
  { name: 'SiteOne', column: 'SiteOneCOGS' },
  { name: 'Imperial', column: 'ImperialCOGS' },
  { name: 'HomeDepot', column: 'HomeDepot' },
  { name: 'EverydropMeters', column: 'EverydropMeters' },
  { name: 'Trade', column: 'Trade' },
  { name: 'HorizonDistributors', column: 'HorizonDistributors' },
];

/**
 * Parse price string (e.g., "$99.52" or "$0.00") to number
 */
function parsePrice(priceStr: string | undefined): number | null {
  if (!priceStr || typeof priceStr !== 'string') {
    return null;
  }
  
  // Remove $, commas, and whitespace
  const cleaned = priceStr.replace(/[$,\s]/g, '').trim();
  
  if (!cleaned || cleaned === '' || cleaned === '0.00' || cleaned === '0') {
    return null;
  }
  
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) || parsed <= 0 ? null : parsed;
}

/**
 * Import COGS pricing from CSV file
 */
async function importCogsFromCsv(csvFilePath: string): Promise<{
  skusProcessed: number;
  pricesInserted: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let skusProcessed = 0;
  let pricesInserted = 0;
  const seenSkus = new Map<string, number>(); // Track SKUs we've seen (normalized -> row number)
  
  try {
    log.info('Reading CSV file', { path: csvFilePath });
    const fileContent = readFileSync(csvFilePath, 'utf-8');
    
    log.info('Parsing CSV');
    const records = parse(fileContent, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
    
    log.info(`Found ${records.length} rows in CSV`);
    
    // First pass: detect duplicate SKUs in CSV
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      const rawSku = record.Sku || record.SKU || '';
      if (!rawSku || rawSku.trim() === '') {
        continue;
      }
      
      const normalizedSku = normalizeSku(rawSku);
      if (!normalizedSku) {
        continue;
      }
      
      if (seenSkus.has(normalizedSku)) {
        const firstRow = seenSkus.get(normalizedSku)!;
        const errorMsg = `Duplicate SKU in CSV: "${normalizedSku}" (raw: "${rawSku}") found at row ${i + 2} (header is row 1). First occurrence at row ${firstRow + 2}. Using first occurrence.`;
        errors.push(errorMsg);
        log.warn(`Duplicate SKU detected: ${normalizedSku}`, {
          firstRow: firstRow + 2,
          currentRow: i + 2,
          rawSku,
        });
        // Skip this row, use first occurrence
        continue;
      } else {
        seenSkus.set(normalizedSku, i);
      }
    }
    
    if (errors.length > 0) {
      log.warn(`Found ${errors.length} duplicate SKUs in CSV. Will use first occurrence for each.`);
      // Continue with import, but log warnings
    } else {
      log.info('No duplicate SKUs found in CSV. Proceeding with import...');
    }
    
    // Pricing effective date - start from 2010 to cover all historical orders
    // The 5% reduction for 2020-2024 will be applied by get_lowest_cogs_for_sku function
    const pricingStartDate = new Date('2010-01-01T00:00:00Z');
    
    // Track which SKUs we've already processed to avoid duplicates
    const processedSkus = new Set<string>();
    
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      try {
        const rawSku = record.Sku || record.SKU || '';
        if (!rawSku || rawSku.trim() === '') {
          continue; // Skip rows without SKU
        }
        
        // Normalize SKU
        const normalizedSku = normalizeSku(rawSku);
        if (!normalizedSku) {
          errors.push(`Invalid SKU: ${rawSku}`);
          continue;
        }
        
        // Skip if we've already processed this SKU (duplicate)
        if (processedSkus.has(normalizedSku)) {
          continue;
        }
        processedSkus.add(normalizedSku);
        
        // Upsert SKU catalog
        const title = record.Title || null;
        await upsertSKUCatalog(normalizedSku, rawSku, title, null);
        await upsertSKUAlias(rawSku, normalizedSku);
        
        // Collect vendor prices
        const vendorPrices: Array<{ vendor: string; price: number }> = [];
        
        for (const vendorCol of VENDOR_COLUMNS) {
          const price = parsePrice(record[vendorCol.column]);
          if (price !== null) {
            vendorPrices.push({ vendor: vendorCol.name, price });
          }
        }
        
        // Also check SetCOGS column (might be the calculated minimum)
        const setCogsPrice = parsePrice(record.SetCOGS);
        if (setCogsPrice !== null) {
          // Use SetCOGS if no vendor prices found, or if it's lower than all vendor prices
          if (vendorPrices.length === 0 || setCogsPrice < Math.min(...vendorPrices.map(v => v.price))) {
            vendorPrices.push({ vendor: 'SetCOGS', price: setCogsPrice });
          }
        }
        
        // Always process SKU even if no prices (store in catalog)
        // This ensures all 2421 SKUs are imported
        if (vendorPrices.length === 0) {
          log.debug(`No prices found for SKU: ${normalizedSku} (raw: ${rawSku}) - SKU catalog entry created`);
          skusProcessed++;
          continue;
        }
        
        // Find minimum price (for logging)
        const minPrice = Math.min(...vendorPrices.map(v => v.price));
        
        // Insert pricing for each vendor
        // Store regular prices - the 5% reduction for 2020-2024 will be applied
        // by the get_lowest_cogs_for_sku function when querying
        // We'll store prices from 2010-01-01 onwards (covering all historical orders)
        
        for (const vendorPrice of vendorPrices) {
          try {
            // Store regular price effective from 2010-01-01 (covers all historical orders)
            // The function will apply 5% reduction for 2020-2024 orders
            // Use insertSkuPricing which will error on duplicates
            await insertSkuPricing(
              normalizedSku,
              vendorPrice.vendor,
              vendorPrice.price, // Store regular price
              pricingStartDate, // Effective from 2010-01-01
              null, // No end date
              'csv_import'
            );
            pricesInserted++;
          } catch (error) {
            if (error instanceof DatabaseError && error.message.includes('Duplicate pricing record')) {
              const errorMsg = `Duplicate pricing: ${normalizedSku} from vendor ${vendorPrice.vendor} at ${pricingStartDate.toISOString()}`;
              errors.push(errorMsg);
              log.error(errorMsg);
            } else {
              throw error;
            }
          }
        }
        
        skusProcessed++;
        
        // Log progress every 100 SKUs
        if (skusProcessed % 100 === 0) {
          log.info(`Processed ${skusProcessed} SKUs...`);
        }
      } catch (error) {
        const errorMsg = `Failed to process row: ${error instanceof Error ? error.message : 'Unknown error'}`;
        log.error(errorMsg, error as Error, { record: JSON.stringify(record).substring(0, 200) });
        errors.push(errorMsg);
      }
    }
    
    log.info('Import completed', { skusProcessed, pricesInserted, errors: errors.length });
    
    return { skusProcessed, pricesInserted, errors };
  } catch (error) {
    log.error('CSV import failed', error as Error);
    throw error;
  }
}

/**
 * Main handler
 */
async function main(): Promise<void> {
  let syncLogId: number | null = null;
  
  try {
    log.info('Starting COGS import from CSV');
    
    // Load configuration
    const config = loadConfig();
    
    // Initialize database
    initDatabase(config.databaseUrl);
    
    // Create sync log entry
    syncLogId = await createSyncLog('cogs_import');
    
    // Find CSV file (try multiple locations)
    const possiblePaths = [
      join(process.cwd(), 'Master Pricing - Working.csv'),
      join(process.cwd(), '..', 'Master Pricing - Working.csv'),
      join(process.cwd(), '..', '..', 'Master Pricing - Working.csv'),
      '/Users/workstationa/Library/CloudStorage/OneDrive-Personal/Cursor/sales-data/Master Pricing - Working.csv',
    ];
    
    let csvFilePath: string | null = null;
    for (const path of possiblePaths) {
      try {
        readFileSync(path, 'utf-8');
        csvFilePath = path;
        break;
      } catch {
        // Try next path
      }
    }
    
    if (!csvFilePath) {
      throw new Error(`Could not find "Master Pricing - Working.csv" file. Tried: ${possiblePaths.join(', ')}`);
    }
    
    log.info('Found CSV file', { path: csvFilePath });
    
    // Run import
    const result = await importCogsFromCsv(csvFilePath);
    
    // Update sync log
    const status = result.errors.length === 0 ? 'success' : (result.skusProcessed > 0 ? 'partial' : 'failed');
    await updateSyncLog(syncLogId, status, {
      skusProcessed: result.skusProcessed,
      pricesInserted: result.pricesInserted,
      errors: result.errors.length,
      errorSamples: result.errors.slice(0, 10), // First 10 errors
    });
    
    log.info('COGS import completed', {
      status,
      skusProcessed: result.skusProcessed,
      pricesInserted: result.pricesInserted,
      errors: result.errors.length,
    });
    
    if (result.errors.length > 0) {
      log.warn('Import completed with errors', { errorCount: result.errors.length });
      console.error('Errors:', result.errors.slice(0, 20)); // Print first 20 errors
    }
  } catch (error) {
    log.error('COGS import failed', error as Error);
    
    if (syncLogId) {
      await updateSyncLog(syncLogId, 'failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
    
    console.error('Fatal error:', error);
    process.exit(1);
  }
}

// Run if executed directly
if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('importCogsFromCsv.ts')) {
  main()
    .then(() => {
      process.exit(0);
    })
    .catch(error => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
}

export { importCogsFromCsv };

