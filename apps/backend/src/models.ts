/**
 * TypeScript Data Models
 * 
 * Interfaces for all data structures used throughout the application
 */

// Store Models
export interface Store {
  id: number;
  platform: 'woocommerce' | 'shopify' | 'amazon' | 'walmart';
  code: string;
  name: string;
  isActive: boolean;
  createdAt: Date;
}

// Customer Models
export interface Customer {
  id: number;
  email: string | null;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  billingCountry: string | null;
  billingState: string | null;
  billingCity: string | null;
  billingPostcode: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
  totalOrders: number;
  totalRevenue: number;
  firstOrderDate: Date | null;
  lastOrderDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

// Customer Models
export interface Customer {
  id: number;
  email: string | null;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  company: string | null;
  billingCountry: string | null;
  billingState: string | null;
  billingCity: string | null;
  billingPostcode: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
  totalOrders: number;
  totalRevenue: number;
  firstOrderDate: Date | null;
  lastOrderDate: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

// Order Models
export interface Order {
  id: number;
  storeId: number;
  customerId: number | null;
  externalOrderId: string;
  orderNumber: string | null;
  status: string;
  placedAt: Date;
  updatedAt: Date;
  currency: string | null;
  totalGross: number | null;
  totalTax: number | null;
  totalShipping: number | null; // Customer paid shipping
  totalDiscount: number | null;
  shippingCostActual: number | null; // Actual cost from Shippo
  shippingProfit: number | null; // Overpaid shipping (profit)
  platformFee: number | null; // Platform fee (15% for Amazon/Walmart)
  paymentProcessingFee: number | null; // Payment processing fee (2.9% + $0.30 for WooCommerce/Shopify)
  totalCogs: number | null; // Total COGS for all items in order
  netMargin: number | null; // Net margin = gross_profit + shipping_profit - return_cost - platform_fee - payment_processing_fee
  customerEmail: string | null;
  customerName: string | null;
  customerPhone: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
  createdAt: Date;
  updatedRowAt: Date;
}

export interface OrderItem {
  id: number;
  orderId: number;
  rawSku: string;
  normalizedSku: string;
  title: string | null;
  quantity: number;
  pricePerUnit: number;
  lineSubtotal: number | null;
  lineTotal: number | null;
  cogsPerUnit: number | null;
  lineCogs: number | null;
  lineProfit: number | null;
  createdAt: Date;
}

export interface OrderWithItems extends Order {
  items: OrderItem[];
}

// SKU Models
export interface SKUCatalog {
  normalizedSku: string;
  rawExampleSku: string | null;
  title: string | null;
  category: string | null;
  brand: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SKUAlias {
  id: number;
  rawSku: string;
  normalizedSku: string;
  createdAt: Date;
}

export interface PriceHistory {
  id: number;
  normalizedSku: string;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  costOfGoods: number | null;
  listPrice: number | null;
  source: string | null;
  createdAt: Date;
}

export interface SkuPricing {
  id: number;
  normalizedSku: string;
  vendor: string;
  cogsPrice: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  source: string;
  createdAt: Date;
}

// Sync Models
export interface SyncLog {
  id: number;
  runType: 'nightly_sync' | 'summary_email' | 'cogs_import';
  startedAt: Date;
  finishedAt: Date | null;
  status: 'success' | 'partial' | 'failed';
  details: Record<string, unknown> | null;
}

export interface SyncCheckpoint {
  id: number;
  storeId: number;
  lastSyncedAt: Date;
}

export interface SyncSummary {
  storeCode: string;
  storeName: string;
  platform: string;
  ordersProcessed: number;
  itemsProcessed: number;
  errors: string[];
  success: boolean;
}

// Reporting Models
export interface PeriodSummary {
  label: string;
  start: string;
  end: string;
  revenue: number;
  grossProfit: number;
  unitsSold: number;
  topSkus: {
    normalizedSku: string;
    revenue: number;
    unitsSold: number;
    grossProfit: number;
    title?: string;
  }[];
  topStores: {
    storeCode: string;
    storeName: string;
    revenue: number;
    unitsSold: number;
  }[];
}

export interface SalesSummary {
  generatedAt: string;
  periods: PeriodSummary[];
}

export interface SalesPerformanceQuery {
  from: Date;
  to: Date;
  storeId?: number;
  normalizedSku?: string;
  customerEmail?: string;
  limit?: number;
  offset?: number;
}

export interface SalesPerformanceResult {
  orders: OrderWithItems[];
  totalOrders: number;
  totalRevenue: number;
  totalUnits: number;
}

// Brand and Category Sales Models
export interface BrandSalesMetrics {
  brand: string;
  revenue: number;
  unitsSold: number;
  grossProfit: number;
  marginDollars: number;
  marginPercent: number;
  orderCount: number;
}

export interface CategorySalesMetrics {
  category: string;
  revenue: number;
  unitsSold: number;
  grossProfit: number;
  marginDollars: number;
  marginPercent: number;
  orderCount: number;
}

// API Response Models
export interface APIResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

// Custom Order Models (Stripe)
export interface CustomOrder {
  id: number;
  customerId: number | null;
  stripePaymentIntentId: string | null;
  stripeInvoiceId: string | null;
  stripePaylinkId: string | null;
  orderType: 'paylink' | 'invoice';
  status: 'paid' | 'pending' | 'failed' | 'refunded';
  placedAt: Date;
  paidAt: Date | null;
  currency: string;
  totalCustomerPaid: number;
  totalCustomPaid: number;
  description: string | null;
  customerEmail: string | null;
  customerName: string | null;
  customerPhone: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
}

// Customer Spend Response
export interface CustomerSpendResponse {
  customer: Customer;
  totalRevenue: number;
  orderCount: number;
  stores: string[];
  breakdown: Array<{ store: string; platform: string; revenue: number; orderCount: number }>;
}

