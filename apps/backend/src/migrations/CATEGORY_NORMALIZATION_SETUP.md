# Category Normalization Setup

This guide explains how to set up category normalization to group similar categories from different stores together.

## Overview

Category normalization allows you to map different category names from various stores to a single normalized category name. For example:
- "Lights" → "Lighting"
- "Light Fixtures" → "Lighting"
- "Lighting Products" → "Lighting"

All category queries will automatically use normalized categories, so sales reports will group these together.

## Step 1: Run the Migration

Run the migration to create the `category_aliases` table and the `get_normalized_category()` function:

```bash
cd apps/backend
npm run migrate:categories
```

Or manually:

```bash
cd apps/backend
npx tsx src/migrations/runCategoryMigration.ts
```

This will:
1. Create the `category_aliases` table
2. Create the `get_normalized_category()` SQL function
3. Analyze existing categories in your database
4. Populate initial category mappings

## Step 2: Review and Add Mappings

After running the migration, review the mappings that were created. The script will:
- Create self-mappings for all existing categories (raw → same name)
- Add common variations (e.g., "Lights" → "Lighting")

### View Current Mappings

```sql
SELECT raw_category, normalized_category, COUNT(*) as usage_count
FROM category_aliases
ORDER BY normalized_category, raw_category;
```

### Add New Mappings

To add a new mapping, insert into the `category_aliases` table:

```sql
INSERT INTO category_aliases (raw_category, normalized_category)
VALUES ('Your Raw Category', 'Normalized Category')
ON CONFLICT (raw_category, normalized_category) DO NOTHING;
```

### Update Existing Mappings

To change a mapping:

```sql
UPDATE category_aliases
SET normalized_category = 'New Normalized Name'
WHERE raw_category = 'Raw Category Name';
```

## Step 3: Verify Normalization

Test that normalization is working:

```sql
-- Test the function
SELECT 
  category as raw_category,
  get_normalized_category(category) as normalized_category
FROM sku_catalog
WHERE category IS NOT NULL
LIMIT 10;

-- See category sales with normalization
SELECT 
  get_normalized_category(sc.category) as category,
  SUM(oi.line_total) as revenue
FROM orders o
JOIN order_items oi ON oi.order_id = o.id
LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku
WHERE o.placed_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY get_normalized_category(sc.category)
ORDER BY revenue DESC;
```

## Common Category Mappings

Here are some common mappings you might want to add:

```sql
-- Lighting variations
INSERT INTO category_aliases (raw_category, normalized_category) VALUES
  ('Lights', 'Lighting'),
  ('Light Fixtures', 'Lighting'),
  ('Lighting Fixtures', 'Lighting'),
  ('LED Lighting', 'Lighting'),
  ('Outdoor Lighting', 'Lighting'),
  ('Indoor Lighting', 'Lighting')
ON CONFLICT DO NOTHING;

-- Irrigation variations
INSERT INTO category_aliases (raw_category, normalized_category) VALUES
  ('Irrigation Products', 'Irrigation'),
  ('Irrigation Supplies', 'Irrigation'),
  ('Sprinklers', 'Irrigation'),
  ('Sprinkler Systems', 'Irrigation')
ON CONFLICT DO NOTHING;

-- Tools variations
INSERT INTO category_aliases (raw_category, normalized_category) VALUES
  ('Hand Tools', 'Tools'),
  ('Power Tools', 'Tools'),
  ('Garden Tools', 'Tools')
ON CONFLICT DO NOTHING;
```

## How It Works

1. **Raw categories** are stored in `sku_catalog.category` as they come from stores
2. **Category aliases** map raw categories to normalized categories
3. **Queries** use `get_normalized_category()` to return normalized categories
4. If no alias exists, the raw category is used (backward compatible)

## Benefits

- **Unified reporting**: Similar categories from different stores are grouped together
- **Better analytics**: See total sales across all variations of a category
- **Flexible**: Easy to add/update mappings without changing data
- **Backward compatible**: Existing categories without mappings still work

## Troubleshooting

### Categories not normalizing

1. Check that the mapping exists:
   ```sql
   SELECT * FROM category_aliases WHERE raw_category = 'Your Category';
   ```

2. Test the function:
   ```sql
   SELECT get_normalized_category('Your Category');
   ```

3. Verify the function exists:
   ```sql
   SELECT proname FROM pg_proc WHERE proname = 'get_normalized_category';
   ```

### Need to re-run population

If you want to re-populate mappings (e.g., after adding new categories):

```bash
npx tsx src/migrations/populateCategoryAliases.ts
```

Note: This will add new mappings but won't delete existing ones.

