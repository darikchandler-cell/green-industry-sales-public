/**
 * Hetzner Servers API Route
 * GET /api/hetzner/servers - List all servers from Hetzner with costs and store assignments
 * POST /api/hetzner/servers/sync - Trigger a sync of Hetzner costs
 */

import { NextRequest, NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/db';
import { protectAPI } from '../../middleware';
import { decryptCredentials } from '@/lib/encryption';
import { z } from 'zod';

const HETZNER_API_BASE = 'https://api.hetzner.cloud/v1';
const EUR_TO_USD_RATE = 1.08;

interface HetznerServer {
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

async function fetchHetznerServers(apiToken: string): Promise<HetznerServer[]> {
  const response = await fetch(`${HETZNER_API_BASE}/servers`, {
    headers: {
      'Authorization': `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Hetzner API error: ${response.status}`);
  }

  const data = await response.json();
  return data.servers || [];
}

function getServerMonthlyPrice(server: HetznerServer): number {
  const locationPrice = server.server_type.prices.find(
    p => p.location === server.datacenter.location.name
  );
  
  if (locationPrice) {
    return parseFloat(locationPrice.price_monthly.gross);
  }
  
  const firstPrice = server.server_type.prices[0];
  return firstPrice ? parseFloat(firstPrice.price_monthly.gross) : 0;
}

export async function GET(request: NextRequest) {
  const authResponse = await protectAPI(request);
  if (authResponse) return authResponse;

  try {
    const searchParams = request.nextUrl.searchParams;
    const credentialId = searchParams.get('credentialId');

    // Get all Hetzner credentials
    let credentialQuery = `
      SELECT id, name, code, encrypted_data, metadata
      FROM credentials
      WHERE provider_type = 'hetzner' AND is_active = true
    `;
    const queryParams: unknown[] = [];

    if (credentialId) {
      credentialQuery += ` AND id = $1`;
      queryParams.push(parseInt(credentialId));
    }

    const credentials = await query<{
      id: number;
      name: string;
      code: string;
      encrypted_data: string;
      metadata: Record<string, unknown> | null;
    }>(credentialQuery, queryParams);

    if (credentials.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          credentials: [],
          servers: [],
          totalMonthlyEUR: 0,
          totalMonthlyUSD: 0,
        },
      });
    }

    // Fetch servers from each credential
    const allServers: Array<{
      credentialId: number;
      credentialName: string;
      server: HetznerServer;
      monthlyEUR: number;
      monthlyUSD: number;
      storeAssignment: {
        storeId: number | null;
        storeName: string | null;
        allocationPercent: number;
      } | null;
    }> = [];

    // Get existing store associations
    const associations = await query<{
      credential_id: number;
      server_id: string;
      store_id: number | null;
      store_name: string | null;
      allocation_percent: string;
    }>(
      `SELECT 
        hsa.credential_id,
        hsa.server_id,
        hsa.store_id,
        s.name as store_name,
        hsa.allocation_percent
      FROM hetzner_server_store_associations hsa
      LEFT JOIN stores s ON s.id = hsa.store_id`
    );

    const associationMap = new Map(
      associations.map(a => [`${a.credential_id}-${a.server_id}`, a])
    );

    let totalMonthlyEUR = 0;
    let totalMonthlyUSD = 0;

    for (const cred of credentials) {
      try {
        const decrypted = await decryptCredentials(cred.encrypted_data);
        const apiToken = decrypted.apiToken as string;

        if (!apiToken) continue;

        const servers = await fetchHetznerServers(apiToken);

        for (const server of servers) {
          const monthlyEUR = getServerMonthlyPrice(server);
          const monthlyUSD = monthlyEUR * EUR_TO_USD_RATE;

          totalMonthlyEUR += monthlyEUR;
          totalMonthlyUSD += monthlyUSD;

          const key = `${cred.id}-${server.id}`;
          const association = associationMap.get(key);

          allServers.push({
            credentialId: cred.id,
            credentialName: cred.name,
            server,
            monthlyEUR,
            monthlyUSD,
            storeAssignment: association ? {
              storeId: association.store_id,
              storeName: association.store_name,
              allocationPercent: parseFloat(association.allocation_percent),
            } : null,
          });
        }
      } catch (error) {
        console.error(`Failed to fetch servers for credential ${cred.name}:`, error);
      }
    }

    return NextResponse.json({
      success: true,
      data: {
        credentials: credentials.map(c => ({
          id: c.id,
          name: c.name,
          code: c.code,
        })),
        servers: allServers.map(s => ({
          credentialId: s.credentialId,
          credentialName: s.credentialName,
          id: s.server.id,
          name: s.server.name,
          ip: s.server.public_net.ipv4?.ip || null,
          type: s.server.server_type.name,
          description: s.server.server_type.description,
          specs: {
            cores: s.server.server_type.cores,
            memory: s.server.server_type.memory,
            disk: s.server.server_type.disk,
          },
          datacenter: s.server.datacenter.name,
          location: {
            name: s.server.datacenter.location.name,
            city: s.server.datacenter.location.city,
            country: s.server.datacenter.location.country,
          },
          status: s.server.status,
          created: s.server.created,
          monthlyEUR: s.monthlyEUR,
          monthlyUSD: s.monthlyUSD,
          storeAssignment: s.storeAssignment,
        })),
        totalMonthlyEUR,
        totalMonthlyUSD,
      },
    });
  } catch (error) {
    console.error('Error fetching Hetzner servers:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch Hetzner servers',
      },
      { status: 500 }
    );
  }
}

