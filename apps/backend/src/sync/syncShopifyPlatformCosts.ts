/**
 * Shopify Platform Costs Sync
 * 
 * Syncs monthly Shopify subscription costs to infrastructure_costs table.
 * Plan costs are configured in credential metadata:
 * 
 * {
 *   shop: "store.myshopify.com",
 *   shopifyPlan: "basic",           // basic, grow, advanced, plus, custom
 *   planCostMonthly: 39,            // If monthly billing
 *   planCostAnnual: 348,            // If annual billing (will be prorated)
 *   billingCycle: "monthly"         // "monthly" or "annual"
 * }
 * 
 * Standard Shopify Plan Pricing (as of 2024):
 * - Basic: $39/month or $29/month billed annually ($348/year)
 * - Grow (Shopify): $105/month or $79/month billed annually ($948/year)
 * - Advanced: $399/month or $299/month billed annually ($3,588/year)
 * - Plus: Starting at $2,300/month (custom pricing)
 */

import { query, queryOne } from '../db.js';
import { decryptCredentials } from '../utils/encryption.js';
import { logger } from '../utils/logger.js';

// Standard plan costs (fallback if not configured in metadata)
const STANDARD_PLAN_COSTS: Record<string, { monthly: number; annual: number }> = {
  basic: { monthly: 39, annual: 348 },
  grow: { monthly: 105, annual: 948 },
  shopify: { monthly: 105, annual: 948 }, // Alias for grow
  advanced: { monthly: 399, annual: 3588 },
  plus: { monthly: 2300, annual: 27600 }, // Base rate, actual may vary
};

export interface ShopifyPlanMetadata {
  shop?: string;
  shopifyPlan?: string;
  planCostMonthly?: number;
  planCostAnnual?: number;
  billingCycle?: 'monthly' | 'annual';
}

export interface PlatformCostResult {
  credentialId: number;
  credentialName: string;
  storeCode: string;
  plan: string;
  billingCycle: string;
  monthlyCost: number;
  success: boolean;
  error?: string;
}

export interface SyncResult {
  storesProcessed: number;
  storesUpdated: number;
  totalMonthlyCost: number;
  results: PlatformCostResult[];
  errors: string[];
}

/**
 * Calculate the monthly cost for a Shopify store based on its plan configuration
 */
function calculateMonthlyCost(metadata: ShopifyPlanMetadata | null): {
  monthlyCost: number;
  plan: string;
  billingCycle: string;
} {
  // Default to basic plan if no metadata
  if (!metadata) {
    return {
      monthlyCost: STANDARD_PLAN_COSTS.basic.monthly,
      plan: 'basic',
      billingCycle: 'monthly',
    };
  }

  const billingCycle = metadata.billingCycle || 'monthly';
  const plan = (metadata.shopifyPlan || 'basic').toLowerCase();

  // If explicit costs are provided, use them
  if (billingCycle === 'annual' && metadata.planCostAnnual) {
    return {
      monthlyCost: metadata.planCostAnnual / 12,
      plan,
      billingCycle,
    };
  }

  if (metadata.planCostMonthly) {
    return {
      monthlyCost: metadata.planCostMonthly,
      plan,
      billingCycle,
    };
  }

  // Fall back to standard pricing
  const standardCosts = STANDARD_PLAN_COSTS[plan] || STANDARD_PLAN_COSTS.basic;
  
  if (billingCycle === 'annual') {
    return {
      monthlyCost: standardCosts.annual / 12,
      plan,
      billingCycle,
    };
  }

  return {
    monthlyCost: standardCosts.monthly,
    plan,
    billingCycle,
  };
}

/**
 * Save platform cost to infrastructure_costs table
 */
async function savePlatformCost(input: {
  credentialId: number;
  storeCode: string;
  storeName: string;
  month: Date;
  monthlyCost: number;
  plan: string;
  billingCycle: string;
}): Promise<void> {
  await queryOne(
    `INSERT INTO infrastructure_costs (
      credential_id, provider, cost_type, month, amount, currency, amount_usd,
      resource_id, resource_name, description, metadata
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    ON CONFLICT (provider, cost_type, resource_id, month)
    DO UPDATE SET
      credential_id = EXCLUDED.credential_id,
      amount = EXCLUDED.amount,
      amount_usd = EXCLUDED.amount_usd,
      resource_name = EXCLUDED.resource_name,
      description = EXCLUDED.description,
      metadata = EXCLUDED.metadata,
      updated_at = NOW()`,
    [
      input.credentialId,
      'shopify',
      'platform_subscription',
      input.month,
      input.monthlyCost,
      'USD',
      input.monthlyCost,
      `shopify-subscription-${input.storeCode}`,
      `${input.storeName} Subscription`,
      `Shopify ${input.plan.charAt(0).toUpperCase() + input.plan.slice(1)} plan (${input.billingCycle})`,
      JSON.stringify({
        plan: input.plan,
        billingCycle: input.billingCycle,
        storeCode: input.storeCode,
      }),
    ]
  );
}

/**
 * Sync Shopify platform costs for the current month
 */
export async function syncShopifyPlatformCosts(targetMonth?: Date): Promise<SyncResult> {
  const log = logger.child({ module: 'shopify-platform-costs-sync' });
  log.info('Starting Shopify platform costs sync');

  const result: SyncResult = {
    storesProcessed: 0,
    storesUpdated: 0,
    totalMonthlyCost: 0,
    results: [],
    errors: [],
  };

  try {
    // Load all Shopify credentials
    const credentials = await query<{
      id: number;
      name: string;
      code: string;
      encrypted_data: string;
      metadata: ShopifyPlanMetadata | null;
    }>(
      `SELECT id, name, code, encrypted_data, metadata
       FROM credentials
       WHERE provider_type = 'shopify' AND is_active = true`
    );

    if (credentials.length === 0) {
      log.info('No Shopify credentials found');
      return result;
    }

    log.info(`Found ${credentials.length} Shopify credentials`);

    // Determine which month to sync
    const currentMonth = targetMonth || new Date();
    currentMonth.setDate(1);
    currentMonth.setHours(0, 0, 0, 0);

    // Process each credential
    for (const cred of credentials) {
      const storeResult: PlatformCostResult = {
        credentialId: cred.id,
        credentialName: cred.name,
        storeCode: cred.code,
        plan: 'unknown',
        billingCycle: 'monthly',
        monthlyCost: 0,
        success: true,
      };

      try {
        result.storesProcessed++;

        // Calculate monthly cost based on metadata
        const { monthlyCost, plan, billingCycle } = calculateMonthlyCost(cred.metadata);
        
        storeResult.plan = plan;
        storeResult.billingCycle = billingCycle;
        storeResult.monthlyCost = monthlyCost;

        // Save to infrastructure_costs
        await savePlatformCost({
          credentialId: cred.id,
          storeCode: cred.code,
          storeName: cred.name,
          month: currentMonth,
          monthlyCost,
          plan,
          billingCycle,
        });

        result.storesUpdated++;
        result.totalMonthlyCost += monthlyCost;

        log.info(`Saved platform cost for ${cred.name}`, {
          plan,
          billingCycle,
          monthlyCost,
        });

      } catch (error) {
        log.error(`Failed to process ${cred.name}`, error as Error);
        storeResult.success = false;
        storeResult.error = error instanceof Error ? error.message : String(error);
        result.errors.push(`${cred.code}: ${storeResult.error}`);
      }

      result.results.push(storeResult);
    }

    log.info('Shopify platform costs sync completed', {
      storesProcessed: result.storesProcessed,
      storesUpdated: result.storesUpdated,
      totalMonthlyCost: result.totalMonthlyCost,
      errors: result.errors.length,
    });

  } catch (error) {
    log.error('Shopify platform costs sync failed', error as Error);
    result.errors.push(error instanceof Error ? error.message : String(error));
  }

  return result;
}

/**
 * Update Shopify plan metadata for a credential
 * Call this to configure a store's plan details
 */
export async function updateShopifyPlanMetadata(
  credentialCode: string,
  planConfig: {
    shopifyPlan: string;
    planCostMonthly?: number;
    planCostAnnual?: number;
    billingCycle: 'monthly' | 'annual';
  }
): Promise<void> {
  const log = logger.child({ module: 'shopify-plan-update', credential: credentialCode });

  // Get current metadata
  const cred = await queryOne<{
    id: number;
    metadata: Record<string, unknown> | null;
  }>(
    `SELECT id, metadata FROM credentials WHERE code = $1 AND provider_type = 'shopify'`,
    [credentialCode]
  );

  if (!cred) {
    throw new Error(`Shopify credential not found: ${credentialCode}`);
  }

  // Merge plan config into existing metadata
  const updatedMetadata = {
    ...(cred.metadata || {}),
    shopifyPlan: planConfig.shopifyPlan,
    billingCycle: planConfig.billingCycle,
    ...(planConfig.planCostMonthly && { planCostMonthly: planConfig.planCostMonthly }),
    ...(planConfig.planCostAnnual && { planCostAnnual: planConfig.planCostAnnual }),
  };

  await query(
    `UPDATE credentials SET metadata = $1, updated_at = NOW() WHERE id = $2`,
    [JSON.stringify(updatedMetadata), cred.id]
  );

  log.info('Updated Shopify plan metadata', { 
    credentialCode, 
    plan: planConfig.shopifyPlan,
    billingCycle: planConfig.billingCycle,
  });
}

