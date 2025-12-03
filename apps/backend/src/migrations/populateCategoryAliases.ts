/**
 * Populate Category Aliases
 * 
 * This script analyzes existing categories in the database and creates
 * normalized category mappings. It also includes common category variations.
 * 
 * Run: npx tsx src/migrations/populateCategoryAliases.ts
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

import { neon } from '@neondatabase/serverless';
import { loadConfig } from '../config.js';

interface CategoryMapping {
  rawCategory: string;
  normalizedCategory: string;
}

// Common category normalization mappings
const commonMappings: CategoryMapping[] = [
  // Lighting variations
  { rawCategory: 'Lights', normalizedCategory: 'Lighting' },
  { rawCategory: 'Light Fixtures', normalizedCategory: 'Lighting' },
  { rawCategory: 'Lighting Fixtures', normalizedCategory: 'Lighting' },
  { rawCategory: 'Lighting Products', normalizedCategory: 'Lighting' },
  { rawCategory: 'LED Lighting', normalizedCategory: 'Lighting' },
  { rawCategory: 'Outdoor Lighting', normalizedCategory: 'Lighting' },
  { rawCategory: 'Indoor Lighting', normalizedCategory: 'Lighting' },
  
  // Irrigation variations
  { rawCategory: 'Irrigation', normalizedCategory: 'Irrigation' },
  { rawCategory: 'Irrigation Products', normalizedCategory: 'Irrigation' },
  { rawCategory: 'Irrigation Supplies', normalizedCategory: 'Irrigation' },
  { rawCategory: 'Irrigation Equipment', normalizedCategory: 'Irrigation' },
  { rawCategory: 'Sprinklers', normalizedCategory: 'Irrigation' },
  { rawCategory: 'Sprinkler Systems', normalizedCategory: 'Irrigation' },
  
  // Tools variations
  { rawCategory: 'Tools', normalizedCategory: 'Tools' },
  { rawCategory: 'Hand Tools', normalizedCategory: 'Tools' },
  { rawCategory: 'Power Tools', normalizedCategory: 'Tools' },
  { rawCategory: 'Garden Tools', normalizedCategory: 'Tools' },
  
  // Parts variations
  { rawCategory: 'Parts', normalizedCategory: 'Parts' },
  { rawCategory: 'Replacement Parts', normalizedCategory: 'Parts' },
  { rawCategory: 'Spare Parts', normalizedCategory: 'Parts' },
  { rawCategory: 'Components', normalizedCategory: 'Parts' },
  
  // Accessories variations
  { rawCategory: 'Accessories', normalizedCategory: 'Accessories' },
  { rawCategory: 'Product Accessories', normalizedCategory: 'Accessories' },
];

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

  // Build mappings from existing categories
  const mappings: CategoryMapping[] = [...commonMappings];

  // For existing categories, create self-mappings (raw -> normalized)
  // This ensures all existing categories are normalized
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

populateCategoryAliases()
  .then(() => process.exit(0))
  .catch(error => {
    console.error('❌ Failed to populate category aliases:', error);
    process.exit(1);
  });

