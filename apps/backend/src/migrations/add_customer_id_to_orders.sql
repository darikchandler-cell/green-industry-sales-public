-- Migration: Add customer_id column to orders table
-- This migration adds the customer_id foreign key to the existing orders table

-- Add customer_id column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'orders' AND column_name = 'customer_id'
    ) THEN
        ALTER TABLE orders 
        ADD COLUMN customer_id BIGINT REFERENCES customers(id) ON DELETE SET NULL;
        
        CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id);
        
        RAISE NOTICE 'Added customer_id column to orders table';
    ELSE
        RAISE NOTICE 'customer_id column already exists in orders table';
    END IF;
END $$;

