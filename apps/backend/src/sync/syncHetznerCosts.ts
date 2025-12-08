/**
 * Hetzner Cloud Cost Sync
 * 
 * Fetches server costs from Hetzner Cloud API and stores them in infrastructure_costs
 * 
 * Hetzner API Docs: https://docs.hetzner.cloud/
 * Billing is hourly with monthly cap per server type
 */

import { query, queryOne } from '../db.js';
import { decryptCredentials } from '../utils/encryption.js';
import { logger } from '../utils/logger.js';

const HETZNER_API_BASE = 'https://api.hetzner.cloud/v1';

// EUR to USD conversion rate (should ideally be fetched from an exchange rate API)
const EUR_TO_USD_RATE = 1.08;

export interface HetznerServer {
  id: number;
  name: string;
  public_net: {
    ipv4: { ip: string } | null;
    ipv6: { ip: string } | null;
  };
  server_type: {
    name: string;
    description: string;
    cores: number;
    memory: number;
    disk: number;
    prices: Array<{
      location: string;
      price_hourly: { net: string; gross: string };
      price_monthly: { net: string; gross: string };
    }>;
  };
  datacenter: {
    name: string;
    location: { name: string; city: string; country: string };
  };
  status: string;
  created: string;
}

export interface HetznerFloatingIP {
  id: number;
  name: string | null;
  ip: string;
  type: string;
  server: number | null;
  home_location: { name: string };
}

export interface HetznerVolume {
  id: number;
  name: string;
  size: number;
  server: number | null;
  location: { name: string };
  linux_device: string;
}

export interface HetznerLoadBalancer {
  id: number;
  name: string;
  load_balancer_type: {
    name: string;
    description: string;
    prices: Array<{
      location: string;
      price_hourly: { net: string; gross: string };
      price_monthly: { net: string; gross: string };
    }>;
  };
  location: { name: string };
}

export interface SyncResult {
  credentialId: number;
  credentialName: string;
  serversProcessed: number;
  floatingIPsProcessed: number;
  volumesProcessed: number;
  loadBalancersProcessed: number;
  totalMonthlyEUR: number;
  totalMonthlyUSD: number;
  success: boolean;
  error?: string;
}

async function fetchHetzner<T>(apiToken: string, endpoint: string): Promise<T> {
  const response = await fetch(`${HETZNER_API_BASE}${endpoint}`, {
    headers: {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Hetzner API error ${response.status}: ${errorText}`);
  }

  return response.json();
}

function getServerMonthlyPrice(server: HetznerServer): number {
  // Get price for server's datacenter location
  const locationPrice = server.server_type.prices.find(
    p => p.location === server.datacenter.location.name
  );
  
  if (locationPrice) {
    return parseFloat(locationPrice.price_monthly.gross);
  }
  
  // Fallback to first available price
  const firstPrice = server.server_type.prices[0];
  return firstPrice ? parseFloat(firstPrice.price_monthly.gross) : 0;
}

function getLoadBalancerMonthlyPrice(lb: HetznerLoadBalancer): number {
  const locationPrice = lb.load_balancer_type.prices.find(
    p => p.location === lb.location.name
  );
  
  if (locationPrice) {
    return parseFloat(locationPrice.price_monthly.gross);
  }
  
  const firstPrice = lb.load_balancer_type.prices[0];
  return firstPrice ? parseFloat(firstPrice.price_monthly.gross) : 0;
}

// Floating IP standard price (per Hetzner pricing)
const FLOATING_IP_MONTHLY_EUR = 3.00;

// Volume price per GB/month (per Hetzner pricing)
const VOLUME_PRICE_PER_GB_EUR = 0.052;

interface InfrastructureCostInput {
  credentialId: number;
  provider: string;
  costType: string;
  month: Date;
  amount: number;
  currency: string;
  amountUsd: number;
  resourceId: string;
  resourceName: string;
  description: string;
  metadata: Record<string, unknown>;
}

async function saveInfrastructureCost(input: InfrastructureCostInput): Promise<void> {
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
      input.provider,
      input.costType,
      input.month,
      input.amount,
      input.currency,
      input.amountUsd,
      input.resourceId,
      input.resourceName,
      input.description,
      JSON.stringify(input.metadata),
    ]
  );
}

async function upsertServerAssociation(
  credentialId: number,
  serverId: string,
  serverName: string,
  serverIp: string | null
): Promise<void> {
  // Upsert server association (without store assignment)
  await queryOne(
    `INSERT INTO hetzner_server_store_associations (
      credential_id, server_id, server_name, server_ip
    ) VALUES ($1, $2, $3, $4)
    ON CONFLICT (credential_id, server_id)
    DO UPDATE SET
      server_name = EXCLUDED.server_name,
      server_ip = EXCLUDED.server_ip,
      updated_at = NOW()`,
    [credentialId, serverId, serverName, serverIp]
  );
}

export async function syncHetznerCosts(targetMonth?: Date): Promise<SyncResult[]> {
  const log = logger.child({ module: 'hetzner-costs-sync' });
  log.info('Starting Hetzner costs sync');

  const results: SyncResult[] = [];

  try {
    // 1. Load all Hetzner credentials
    const credentials = await query<{
      id: number;
      name: string;
      code: string;
      encrypted_data: string;
      metadata: Record<string, unknown> | null;
    }>(
      `SELECT id, name, code, encrypted_data, metadata
       FROM credentials
       WHERE provider_type = 'hetzner' AND is_active = true`
    );

    if (credentials.length === 0) {
      log.info('No Hetzner credentials found');
      return [];
    }

    log.info(`Found ${credentials.length} Hetzner credentials`);

    // Determine which month to sync
    const currentMonth = targetMonth || new Date();
    currentMonth.setDate(1);
    currentMonth.setHours(0, 0, 0, 0);

    // 2. Process each credential (each Hetzner project)
    for (const cred of credentials) {
      const result: SyncResult = {
        credentialId: cred.id,
        credentialName: cred.name,
        serversProcessed: 0,
        floatingIPsProcessed: 0,
        volumesProcessed: 0,
        loadBalancersProcessed: 0,
        totalMonthlyEUR: 0,
        totalMonthlyUSD: 0,
        success: true,
      };

      try {
        const decrypted = await decryptCredentials(cred.encrypted_data);
        const apiToken = decrypted.apiToken as string;

        if (!apiToken) {
          throw new Error('Missing Hetzner API token in credentials');
        }

        // 3. Fetch and save servers
        log.info(`Fetching servers for ${cred.name}...`);
        const serversResponse = await fetchHetzner<{ servers: HetznerServer[] }>(apiToken, '/servers');
        const servers = serversResponse.servers || [];

        for (const server of servers) {
          const monthlyEUR = getServerMonthlyPrice(server);
          const monthlyUSD = monthlyEUR * EUR_TO_USD_RATE;

          result.totalMonthlyEUR += monthlyEUR;
          result.totalMonthlyUSD += monthlyUSD;

          await saveInfrastructureCost({
            credentialId: cred.id,
            provider: 'hetzner',
            costType: 'server',
            month: currentMonth,
            amount: monthlyEUR,
            currency: 'EUR',
            amountUsd: monthlyUSD,
            resourceId: String(server.id),
            resourceName: server.name,
            description: `${server.server_type.description} in ${server.datacenter.location.city}, ${server.datacenter.location.country}`,
            metadata: {
              serverType: server.server_type.name,
              cores: server.server_type.cores,
              memory: server.server_type.memory,
              disk: server.server_type.disk,
              datacenter: server.datacenter.name,
              location: server.datacenter.location.name,
              status: server.status,
              created: server.created,
              ipv4: server.public_net.ipv4?.ip || null,
            },
          });

          // Also update/create server association record
          await upsertServerAssociation(
            cred.id,
            String(server.id),
            server.name,
            server.public_net.ipv4?.ip || null
          );

          result.serversProcessed++;
        }

        // 4. Fetch and save floating IPs
        log.info(`Fetching floating IPs for ${cred.name}...`);
        const floatingIPsResponse = await fetchHetzner<{ floating_ips: HetznerFloatingIP[] }>(apiToken, '/floating_ips');
        const floatingIPs = floatingIPsResponse.floating_ips || [];

        for (const ip of floatingIPs) {
          const monthlyEUR = FLOATING_IP_MONTHLY_EUR;
          const monthlyUSD = monthlyEUR * EUR_TO_USD_RATE;

          result.totalMonthlyEUR += monthlyEUR;
          result.totalMonthlyUSD += monthlyUSD;

          await saveInfrastructureCost({
            credentialId: cred.id,
            provider: 'hetzner',
            costType: 'floating_ip',
            month: currentMonth,
            amount: monthlyEUR,
            currency: 'EUR',
            amountUsd: monthlyUSD,
            resourceId: String(ip.id),
            resourceName: ip.name || ip.ip,
            description: `Floating IP: ${ip.ip} (${ip.type})`,
            metadata: {
              ip: ip.ip,
              type: ip.type,
              homeLocation: ip.home_location.name,
              attachedServer: ip.server,
            },
          });

          result.floatingIPsProcessed++;
        }

        // 5. Fetch and save volumes
        log.info(`Fetching volumes for ${cred.name}...`);
        const volumesResponse = await fetchHetzner<{ volumes: HetznerVolume[] }>(apiToken, '/volumes');
        const volumes = volumesResponse.volumes || [];

        for (const vol of volumes) {
          const monthlyEUR = vol.size * VOLUME_PRICE_PER_GB_EUR;
          const monthlyUSD = monthlyEUR * EUR_TO_USD_RATE;

          result.totalMonthlyEUR += monthlyEUR;
          result.totalMonthlyUSD += monthlyUSD;

          await saveInfrastructureCost({
            credentialId: cred.id,
            provider: 'hetzner',
            costType: 'volume',
            month: currentMonth,
            amount: monthlyEUR,
            currency: 'EUR',
            amountUsd: monthlyUSD,
            resourceId: String(vol.id),
            resourceName: vol.name,
            description: `Volume: ${vol.size}GB`,
            metadata: {
              sizeGB: vol.size,
              location: vol.location.name,
              attachedServer: vol.server,
              linuxDevice: vol.linux_device,
            },
          });

          result.volumesProcessed++;
        }

        // 6. Fetch and save load balancers
        log.info(`Fetching load balancers for ${cred.name}...`);
        try {
          const lbResponse = await fetchHetzner<{ load_balancers: HetznerLoadBalancer[] }>(apiToken, '/load_balancers');
          const loadBalancers = lbResponse.load_balancers || [];

          for (const lb of loadBalancers) {
            const monthlyEUR = getLoadBalancerMonthlyPrice(lb);
            const monthlyUSD = monthlyEUR * EUR_TO_USD_RATE;

            result.totalMonthlyEUR += monthlyEUR;
            result.totalMonthlyUSD += monthlyUSD;

            await saveInfrastructureCost({
              credentialId: cred.id,
              provider: 'hetzner',
              costType: 'load_balancer',
              month: currentMonth,
              amount: monthlyEUR,
              currency: 'EUR',
              amountUsd: monthlyUSD,
              resourceId: String(lb.id),
              resourceName: lb.name,
              description: `Load Balancer: ${lb.load_balancer_type.description}`,
              metadata: {
                type: lb.load_balancer_type.name,
                location: lb.location.name,
              },
            });

            result.loadBalancersProcessed++;
          }
        } catch (error) {
          // Load balancers endpoint might not be available on all accounts
          log.warn(`Could not fetch load balancers for ${cred.name}`, error as Error);
        }

        log.info(`Synced Hetzner costs for ${cred.name}`, {
          servers: result.serversProcessed,
          floatingIPs: result.floatingIPsProcessed,
          volumes: result.volumesProcessed,
          loadBalancers: result.loadBalancersProcessed,
          totalMonthlyEUR: result.totalMonthlyEUR,
          totalMonthlyUSD: result.totalMonthlyUSD,
        });

      } catch (error) {
        log.error(`Failed to sync Hetzner costs for ${cred.name}`, error as Error);
        result.success = false;
        result.error = error instanceof Error ? error.message : String(error);
      }

      results.push(result);
    }

  } catch (error) {
    log.error('Hetzner costs sync failed globally', error as Error);
  }

  return results;
}

/**
 * Get all servers from a specific Hetzner credential
 */
export async function getHetznerServers(credentialId: number): Promise<HetznerServer[]> {
  const cred = await queryOne<{
    id: number;
    encrypted_data: string;
  }>(
    `SELECT id, encrypted_data FROM credentials WHERE id = $1 AND provider_type = 'hetzner' AND is_active = true`,
    [credentialId]
  );

  if (!cred) {
    throw new Error('Hetzner credential not found');
  }

  const decrypted = await decryptCredentials(cred.encrypted_data);
  const apiToken = decrypted.apiToken as string;

  if (!apiToken) {
    throw new Error('Missing Hetzner API token in credentials');
  }

  const response = await fetchHetzner<{ servers: HetznerServer[] }>(apiToken, '/servers');
  return response.servers || [];
}

