/**
 * COGS Constants
 * Shared constants for COGS API routes
 */

// Known vendors list
export const VENDORS = [
  'Ewing',
  'SiteOne',
  'Imperial',
  'HomeDepot',
  'EverydropMeters',
  'Trade',
  'HorizonDistributors',
  'SetCOGS',
] as const;

export type Vendor = (typeof VENDORS)[number];

