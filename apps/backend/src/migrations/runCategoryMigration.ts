/**
 * Run Category Aliases Migration
 * 
 * This script runs the category_aliases table migration and then
 * populates it with initial mappings.
 * 
 * Run: npx tsx src/migrations/runCategoryMigration.ts
 */

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { readFileSync } from 'fs';
import { join } from 'path';
import { neon } from '@neondatabase/serverless';
import { loadConfig } from '../config.js';

async function runMigration() {
  const config = loadConfig();
  const sql = neon(config.databaseUrl);

  console.log('📦 Running category_aliases migration...\n');

  const migrationPath = join(process.cwd(), 'src', 'migrations', 'add_category_aliases_table.sql');
  const migrationSQL = readFileSync(migrationPath, 'utf-8');

  // Simple approach: split on semicolons, but keep function bodies together
  let cleanSQL = migrationSQL
    .split('\n')
    .filter(line => {
      const trimmed = line.trim();
      return !trimmed.startsWith('--') || trimmed.startsWith('-- Migration:');
    })
    .join('\n');

  // Extract functions first (they contain semicolons)
  const functionRegex = /(CREATE\s+(OR\s+REPLACE\s+)?FUNCTION[\s\S]*?\$\$[\s\S]*?\$\$\s+LANGUAGE[^;]+;)/gi;
  const functions: string[] = [];
  cleanSQL = cleanSQL.replace(functionRegex, (match) => {
    functions.push(match.trim());
    return `-- FUNCTION_PLACEHOLDER_${functions.length - 1}`;
  });

  // Now split remaining statements by semicolon
  const statements: string[] = [];
  const parts = cleanSQL.split(';');

  for (let i = 0; i < parts.length; i++) {
    let part = parts[i].trim();

    // Replace function placeholders
    const placeholderMatch = part.match(/-- FUNCTION_PLACEHOLDER_(\d+)/);
    if (placeholderMatch) {
      const funcIndex = parseInt(placeholderMatch[1]);
      part = functions[funcIndex];
    }

    if (part && part.length > 5 && !part.startsWith('--')) {
      statements.push(part + ';');
    }
  }

  // Execute each statement
  for (let i = 0; i < statements.length; i++) {
    const statement = statements[i];
    if (!statement || statement.length < 10) continue;

    try {
      await sql(statement);
      console.log(`✓ Executed statement ${i + 1}/${statements.length}`);
    } catch (error) {
      // Ignore "already exists" errors
      if (error instanceof Error) {
        const err = error as any;
        if (err.message?.includes('already exists') ||
          err.message?.includes('duplicate key') ||
          err.code === '42P07' || // relation already exists
          err.code === '42710') {  // duplicate object
          console.log(`⚠ Statement ${i + 1} already applied (skipping)`);
          continue;
        }
      }
      console.error(`✗ Failed on statement ${i + 1}:`, statement.substring(0, 150));
      throw error;
    }
  }

  console.log('\n✅ Migration completed successfully!\n');
}

// Populate category aliases
async function populateCategoryAliases() {
  const config = loadConfig();
  const sql = neon(config.databaseUrl);

  console.log('📊 Analyzing existing categories...');

  // Get all unique categories from sku_catalog
  const existingCategories = await sql`
    SELECT category, COUNT(*)::int as count
    FROM sku_catalog
    WHERE category IS NOT NULL
    GROUP BY category
    ORDER BY count DESC
  ` as Array<{ category: string | null; count: number }>;

  console.log(`Found ${existingCategories.length} unique categories`);
  console.log('\nTop categories:');
  existingCategories.slice(0, 10).forEach(cat => {
    console.log(`  - ${cat.category}: ${cat.count} SKUs`);
  });

  // Common category normalization mappings
  const commonMappings: Array<{ rawCategory: string; normalizedCategory: string }> = [
    // Lighting variations
    { rawCategory: 'Lights', normalizedCategory: 'Lighting' },
    { rawCategory: 'Light Fixtures', normalizedCategory: 'Lighting' },
    { rawCategory: 'Lighting Fixtures', normalizedCategory: 'Lighting' },
    { rawCategory: 'Lighting Products', normalizedCategory: 'Lighting' },
    { rawCategory: 'LED Lighting', normalizedCategory: 'Lighting' },
    { rawCategory: 'Outdoor Lighting', normalizedCategory: 'Lighting' },
    { rawCategory: 'Indoor Lighting', normalizedCategory: 'Lighting' },
    
    // Irrigation variations
    { rawCategory: 'Irrigation Products', normalizedCategory: 'Irrigation' },
    { rawCategory: 'Irrigation Supplies', normalizedCategory: 'Irrigation' },
    { rawCategory: 'Irrigation Equipment', normalizedCategory: 'Irrigation' },
    { rawCategory: 'Sprinklers', normalizedCategory: 'Irrigation' },
    { rawCategory: 'Sprinkler Systems', normalizedCategory: 'Irrigation' },
    
    // Tools variations
    { rawCategory: 'Hand Tools', normalizedCategory: 'Tools' },
    { rawCategory: 'Power Tools', normalizedCategory: 'Tools' },
    { rawCategory: 'Garden Tools', normalizedCategory: 'Tools' },
    
    // Parts variations
    { rawCategory: 'Replacement Parts', normalizedCategory: 'Parts' },
    { rawCategory: 'Spare Parts', normalizedCategory: 'Parts' },
    { rawCategory: 'Components', normalizedCategory: 'Parts' },
    
    // Accessories variations
    { rawCategory: 'Product Accessories', normalizedCategory: 'Accessories' },
  ];

  // Build mappings from existing categories
  const mappings: Array<{ rawCategory: string; normalizedCategory: string }> = [...commonMappings];

  // For existing categories, create self-mappings (raw -> normalized)
  for (const cat of existingCategories) {
    if (cat.category) {
      // Check if we already have a mapping for this category
      const existingMapping = mappings.find(m => m.rawCategory === cat.category);
      if (!existingMapping) {
        // Use the category as-is for normalization (can be updated later)
        mappings.push({
          rawCategory: cat.category,
          normalizedCategory: cat.category,
        });
      }
    }
  }

  console.log(`\n📝 Inserting ${mappings.length} category mappings...`);

  // Insert mappings (ignore duplicates)
  let inserted = 0;
  let skipped = 0;

  for (const mapping of mappings) {
    try {
      await sql`
        INSERT INTO category_aliases (raw_category, normalized_category)
        VALUES (${mapping.rawCategory}, ${mapping.normalizedCategory})
        ON CONFLICT (raw_category, normalized_category) DO NOTHING
      `;
      inserted++;
    } catch (error) {
      if (error instanceof Error && error.message.includes('duplicate')) {
        skipped++;
      } else {
        console.error(`Error inserting mapping ${mapping.rawCategory} -> ${mapping.normalizedCategory}:`, error);
      }
    }
  }

  console.log(`✅ Inserted ${inserted} new mappings`);
  if (skipped > 0) {
    console.log(`⚠️  Skipped ${skipped} duplicate mappings`);
  }

  // Show summary
  const totalMappings = await sql`
    SELECT COUNT(*)::int as count FROM category_aliases
  ` as Array<{ count: number }>;

  console.log(`\n📊 Total category mappings: ${totalMappings[0].count}`);

  // Show some example mappings
  const examples = await sql`
    SELECT raw_category, normalized_category
    FROM category_aliases
    ORDER BY raw_category
    LIMIT 20
  ` as Array<{ raw_category: string; normalized_category: string }>;

  console.log('\nExample mappings:');
  examples.forEach(ex => {
    if (ex.raw_category !== ex.normalized_category) {
      console.log(`  ${ex.raw_category} → ${ex.normalized_category}`);
    }
  });

  console.log('\n✅ Category aliases populated successfully!');
  console.log('\n💡 Tip: You can add more mappings by inserting into category_aliases table');
  console.log('   Example: INSERT INTO category_aliases (raw_category, normalized_category)');
  console.log('            VALUES (\'Your Raw Category\', \'Normalized Category\');');
}

async function main() {
  try {
    // Run the migration first
    await runMigration();

    // Then populate the aliases
    console.log('\n📊 Populating category aliases...\n');
    await populateCategoryAliases();
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

main();

