
import { GoogleAdsApi, enums } from 'google-ads-api';
import { loadConfig } from '../config.js';
import { loadCredentialsFromDB } from '../utils/loadCredentialsFromDB.js';
import { query, queryOne } from '../db.js';
import { logger } from '../utils/logger.js';

interface GoogleAdsConfig {
  clientId: string;
  clientSecret: string;
  developerToken: string;
}

interface SyncResult {
  credentialId: number;
  credentialName: string;
  storesProcessed: number;
  recordsSynced: number;
  success: boolean;
  error?: string;
}

// Map Google Ads fields to our DB fields
// Resource: https://developers.google.com/google-ads/api/fields/v16/account_budget_proposal
// We want account performance, so we look at 'customer' or 'campaign' level reports.
// Actually, 'customer' resource has some metrics, but usually we query 'customer' resource 
// joining 'metrics' and 'segments.date'.

export async function syncGoogleAds(config: any): Promise<SyncResult[]> {
  const log = logger.child({ module: 'google-ads-sync' });
  log.info('Starting Google Ads sync');

  const results: SyncResult[] = [];

  try {
    // 1. Load all Google Ads credentials
    const credentials = await loadCredentialsFromDB();
    const googleAdsCreds = credentials.filter(c => c.providerType === 'google-ads');

    if (googleAdsCreds.length === 0) {
      log.info('No Google Ads credentials found');
      return [];
    }

    log.info(`Found ${googleAdsCreds.length} Google Ads credentials`);

    // 2. Process each credential
    for (const cred of googleAdsCreds) {
      const result: SyncResult = {
        credentialId: cred.id,
        credentialName: cred.name,
        storesProcessed: 0,
        recordsSynced: 0,
        success: true,
      };

      try {
        const { clientId, clientSecret, developerToken, refreshToken, customerId } = cred.credentials;

        if (!clientId || !clientSecret || !developerToken || !refreshToken) {
          throw new Error('Missing required credential fields');
        }

        // Initialize Google Ads Client
        const client = new GoogleAdsApi({
          client_id: clientId,
          client_secret: clientSecret,
          developer_token: developerToken,
        });

        // 3. Get associated stores for this credential
        // We need to know which stores are linked to this credential to map the data
        const associations = await query<{ store_id: number }>(
          `SELECT store_id FROM google_ads_store_associations WHERE credential_id = $1`,
          [cred.id]
        );

        if (associations.length === 0) {
          log.info(`No stores associated with credential ${cred.name} (${cred.id})`);
          results.push(result);
          continue;
        }

        // If multiple stores are associated with ONE credential, we have a problem:
        // How to split the spend?
        // Assumption: If multiple stores, we might need to look at Campaign Names or 
        // maybe the credential is for a Manager Account (MCC) and each store has a sub-account ID?
        //
        // For this implementation, we will assume:
        // Case A: Credential has a specific 'customerId' (single account). We sync that account's data.
        //         If associated with multiple stores, we duplicate the data? Or split it?
        //         Better: Log a warning if associated with multiple stores and no splitting logic.
        //         For now, we'll assign the FULL spend to ALL associated stores (which might be wrong if not intended).
        //         BUT, typically users will link 1 Ads Account -> 1 Store.
        
        let targetCustomerId = customerId; // From credential metadata
        
        // If no customerId in credential, we try to list accessible customers?
        // For simplicity, we require customerId in the credential metadata or we can't sync.
        if (!targetCustomerId) {
           // Try to list accessible customers if possible, or just fail.
           // Let's try to get the customer list using the API.
           const customers = await client.listAccessibleCustomers(refreshToken);
           if (customers.resource_names.length > 0) {
             // Just take the first one? Risky.
             // We'll log error.
             throw new Error('No Customer ID specified in credential. Please update credential with Customer ID.');
           } else {
              throw new Error('No accessible customers found for this credential.');
           }
        }
        
        // Clean customer ID (remove dashes)
        targetCustomerId = targetCustomerId.replace(/-/g, '');

        const customer = client.Customer({
          customer_id: targetCustomerId,
          refresh_token: refreshToken,
        });

        // 4. Fetch Report (Last 30 days to be safe/catch up)
        // Query: metrics.cost_micros, metrics.impressions, metrics.clicks, metrics.conversions
        // Segment: segments.date
        const queryText = `
          SELECT 
            segments.date, 
            metrics.cost_micros, 
            metrics.impressions, 
            metrics.clicks, 
            metrics.conversions 
          FROM customer 
          WHERE segments.date DURING LAST_30_DAYS
          ORDER BY segments.date DESC
        `;

        const reportStream = await customer.query(queryText);
        
        // Aggregate rows (Google Ads returns one row per day)
        for await (const row of reportStream) {
          const date = row.segments.date; // YYYY-MM-DD
          const spend = Number(row.metrics.cost_micros) / 1_000_000; // Convert micros to standard currency
          const impressions = Number(row.metrics.impressions);
          const clicks = Number(row.metrics.clicks);
          const conversions = Number(row.metrics.conversions);

          // 5. Save to DB for EACH associated store
          for (const assoc of associations) {
            await saveAdSpend(cred.id, assoc.store_id, date, {
              spend,
              impressions,
              clicks,
              conversions,
            });
            result.recordsSynced++;
          }
        }

        result.storesProcessed = associations.length;

      } catch (error) {
        log.error(`Failed to sync credential ${cred.name}`, error as Error);
        result.success = false;
        result.error = error instanceof Error ? error.message : String(error);
      }

      results.push(result);
    }

  } catch (error) {
    log.error('Google Ads sync failed globally', error as Error);
  }

  return results;
}

async function saveAdSpend(
  credentialId: number, 
  storeId: number, 
  date: string, 
  metrics: { spend: number; impressions: number; clicks: number; conversions: number }
) {
  // Calculate derived metrics
  const { spend, impressions, clicks, conversions } = metrics;
  
  const costPerClick = clicks > 0 ? spend / clicks : 0;
  const clickThroughRate = impressions > 0 ? (clicks / impressions) * 100 : 0;
  const conversionRate = clicks > 0 ? (conversions / clicks) * 100 : 0;

  await queryOne(
    `INSERT INTO google_ads_spend (
      credential_id, store_id, date, spend, impressions, clicks, conversions,
      cost_per_click, click_through_rate, conversion_rate
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
    ON CONFLICT (credential_id, store_id, date)
    DO UPDATE SET
      spend = EXCLUDED.spend,
      impressions = EXCLUDED.impressions,
      clicks = EXCLUDED.clicks,
      conversions = EXCLUDED.conversions,
      cost_per_click = EXCLUDED.cost_per_click,
      click_through_rate = EXCLUDED.click_through_rate,
      conversion_rate = EXCLUDED.conversion_rate,
      updated_at = NOW()`,
    [
      credentialId, storeId, date, spend, impressions, clicks, conversions,
      costPerClick, clickThroughRate, conversionRate
    ]
  );
}

