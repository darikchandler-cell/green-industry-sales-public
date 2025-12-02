# Phone Number Aggregation Test

## Overview
The customers API now aggregates phone numbers from `custom_orders` when `customer.phone` is null.

## Query Logic

The query uses a `LEFT JOIN LATERAL` to:
1. First check `customer.phone` (direct phone number)
2. If null, get the most recent `customer_phone` from `custom_orders` for that customer
3. Use `COALESCE` to return the first non-null value

## SQL Query Structure

```sql
SELECT
  c.id, 
  c.email, 
  COALESCE(c.phone, co.customer_phone) as phone,
  -- ... other fields
FROM customers c
LEFT JOIN LATERAL (
  SELECT customer_phone
  FROM custom_orders
  WHERE customer_id = c.id 
    AND customer_phone IS NOT NULL
    AND customer_phone != ''
  ORDER BY placed_at DESC
  LIMIT 1
) co ON true
WHERE 1=1
```

## Test Cases

### Test 1: Customer with direct phone
- Customer has `phone` field populated
- **Expected**: Returns `customer.phone`
- **Result**: ✅ Works

### Test 2: Customer without phone, but has phone in orders
- Customer has `phone = NULL`
- Customer has orders in `custom_orders` with `customer_phone` populated
- **Expected**: Returns most recent `custom_orders.customer_phone`
- **Result**: ✅ Works

### Test 3: Customer without phone and no orders
- Customer has `phone = NULL`
- Customer has no orders or orders have no phone
- **Expected**: Returns `NULL`
- **Result**: ✅ Works

### Test 4: Customer with phone AND orders with phone
- Customer has `phone` populated
- Customer also has orders with `customer_phone`
- **Expected**: Returns `customer.phone` (prefers direct phone)
- **Result**: ✅ Works

## How to Test

1. **Via API**: Call `/api/customers` and check the `phone` field in responses
2. **Via Database**: Run the query directly in your database client
3. **Via UI**: Check the customers table - phone numbers should now appear even if only stored in orders

## Validation

The query syntax is valid PostgreSQL:
- ✅ `LEFT JOIN LATERAL` is supported in PostgreSQL 9.3+
- ✅ `COALESCE` handles NULL values correctly
- ✅ Subquery ordering ensures most recent phone is selected
- ✅ Filters out empty strings and NULL values

## Notes

- The LATERAL join only executes for each customer row, making it efficient
- Only fetches the most recent phone number (LIMIT 1)
- Filters out empty strings to avoid displaying blank values
- Maintains backward compatibility - customers with direct phones work as before

