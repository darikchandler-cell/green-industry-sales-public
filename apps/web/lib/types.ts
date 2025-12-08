/**
 * TypeScript Data Models
 * 
 * Re-exported from backend models and extended for frontend use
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

// Google Ads Models
export interface GoogleAdsStoreAssociation {
  id: number;
  uuid: string;
  credentialId: number;
  storeId: number;
  createdAt: Date;
  updatedAt: Date;
  credentialName?: string;
  credentialCode?: string;
  storeName?: string;
  storeCode?: string;
  storePlatform?: string;
}

// Shippo Models
export interface ShippoStoreAssociation {
  id: number;
  uuid: string;
  credentialId: number;
  storeId: number;
  createdAt: Date;
  updatedAt: Date;
  credentialName?: string;
  credentialCode?: string;
  storeName?: string;
  storeCode?: string;
  storePlatform?: string;
}

// Hetzner Models
export interface HetznerStoreAssociation {
  id: number;
  uuid: string;
  credentialId: number;
  storeId: number;
  createdAt: Date;
  updatedAt: Date;
  credentialName?: string;
  credentialCode?: string;
  storeName?: string;
  storeCode?: string;
  storePlatform?: string;
}

export interface GoogleAdsSpend {
  id: number;
  uuid: string;
  credentialId: number;
  storeId: number;
  date: string;
  spend: number;
  impressions: number;
  clicks: number;
  conversions: number;
  costPerClick: number | null;
  clickThroughRate: number | null;
  conversionRate: number | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
  updatedAt: Date;
  credentialName?: string;
  storeName?: string;
  storeCode?: string;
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
  totalCogs?: number;
  platformFee?: number; // Platform fee (15% for Amazon/Walmart)
  netMargin?: number; // Net margin = gross_profit + shipping_profit - return_cost - platform_fee - payment_processing_fee
  marginPercent?: number;
  updatedAt: Date;
  currency: string | null;
  totalGross: number | null;
  totalTax: number | null;
  totalShipping: number | null;
  totalDiscount: number | null;
  shippingCostActual: number | null;
  shippingProfit: number | null;
  returnCost: number | null;
  trackingNumber: string | null;
  shippoCredentialId: number | null;
  customerEmail: string | null;
  customerName: string | null;
  shippingCountry: string | null;
  shippingState: string | null;
  shippingCity: string | null;
  shippingPostcode: string | null;
  createdAt: Date;
  updatedRowAt: Date;
  platform?: 'woocommerce' | 'shopify' | 'amazon' | 'walmart' | null;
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
  createdAt: Date;
  cogs?: number;
  grossProfit?: number;
  marginPercent?: number;
}

export interface TrackingNumber {
  id: number;
  trackingNumber: string;
  carrier: string | null;
  status: string | null;
  shippoTransactionId: string | null;
  labelType?: 'outbound' | 'return';
  createdAt: Date;
}

export interface OrderWithItems extends Order {
  items: OrderItem[];
  trackingNumbers?: TrackingNumber[];
  returnLabels?: TrackingNumber[];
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

// Chart Data Types
export interface ChartDataPoint {
  name: string;
  value: number;
  [key: string]: string | number;
}

export interface TimeSeriesDataPoint {
  date: string;
  revenue: number;
  profit?: number;
  grossProfit?: number;
  netProfit?: number;
  marginPercent?: number;
  orders?: number;
  regularRevenue?: number;
  customRevenue?: number;
}

// Brand and Category Sales Types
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

// SKU Pricing / COGS Models
export interface SkuPricing {
  id: number;
  uuid: string;
  normalizedSku: string;
  vendor: string;
  cogsPrice: number;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  source: string;
  createdAt: Date;
  title?: string | null;
}

export interface SkuPricingCreate {
  sku: string; // Raw SKU - will be normalized
  vendor: string;
  cogsPrice: number;
}

export interface SkuPricingUpdate {
  cogsPrice: number;
}

