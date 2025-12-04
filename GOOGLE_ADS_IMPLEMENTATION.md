# Google Ads Credentials and Ad Spend Tracking Implementation

This document describes the implementation of Google Ads credentials management and ad spend tracking functionality.

## Overview

The implementation adds support for:
1. **Google Ads Credentials**: Secure storage of Google Ads API credentials
2. **Store Associations**: Link Google Ads accounts to specific stores (many-to-many relationship)
3. **Ad Spend Tracking**: Daily tracking of ad spend, impressions, clicks, conversions, and calculated metrics

## Database Changes

### Migration File
`apps/backend/src/migrations/add_google_ads_support.sql`

This migration creates:
1. **`google_ads_store_associations` table**: Links Google Ads credentials to stores
   - `credential_id` → `credentials(id)`
   - `store_id` → `stores(id)`
   - Unique constraint on `(credential_id, store_id)`

2. **`google_ads_spend` table**: Daily ad spend tracking
   - Tracks: spend, impressions, clicks, conversions
   - Calculates: cost per click, click-through rate, conversion rate
   - Unique constraint on `(credential_id, store_id, date)`

### Running the Migration

```bash
cd apps/backend
psql "$NEON_DATABASE_URL" -f src/migrations/add_google_ads_support.sql
```

## Backend Changes

### Updated Files

1. **`apps/backend/src/api/routes/credentials.ts`**
   - Added `'google-ads'` to valid provider types

### New API Endpoints

#### Store Associations
- `GET /api/google-ads/store-associations` - List associations (supports `credentialId` and `storeId` filters)
- `POST /api/google-ads/store-associations` - Create association
- `DELETE /api/google-ads/store-associations/[id]` - Delete association

#### Ad Spend
- `GET /api/google-ads/spend` - Get ad spend data (supports filters: `credentialId`, `storeId`, `from`, `to`)
- `POST /api/google-ads/spend` - Create/update ad spend data (upsert by date)

## Frontend Changes

### Updated Files

1. **`apps/web/lib/types.ts`**
   - Added `GoogleAdsStoreAssociation` interface
   - Added `GoogleAdsSpend` interface
   - Updated `Credential` provider type to include `'google-ads'`

2. **`apps/web/app/api/credentials/route.ts`**
   - Added `'google-ads'` to provider type enum

3. **`apps/web/app/dashboard/credentials/CredentialsClient.tsx`**
   - Added Google Ads icon and color
   - Added Google Ads credential form fields:
     - Client ID
     - Client Secret
     - Refresh Token
     - Developer Token
     - Customer ID (optional, in metadata)
   - Added "Manage Store Associations" button for Google Ads credentials

### New Components

1. **`apps/web/components/google-ads/StoreAssociationsManager.tsx`**
   - Modal component for managing store associations
   - Allows adding/removing store associations for a Google Ads account
   - Shows currently associated stores

2. **`apps/web/app/dashboard/google-ads/page.tsx`** & **`GoogleAdsSpendClient.tsx`**
   - New dashboard page for viewing ad spend data
   - Features:
     - Filter by Google Ads account, store, and date range
     - Summary cards: Total Spend, Impressions, Clicks, Conversions
     - Average metrics: CPC, CTR, Conversion Rate
     - Detailed daily data table

## Usage

### 1. Create Google Ads Credential

1. Navigate to **Credentials** page in dashboard
2. Click **Add Credential**
3. Select **Google Ads** as provider type
4. Fill in:
   - **Name**: Display name (e.g., "Main Google Ads Account")
   - **Code**: Unique identifier (e.g., "main-google-ads")
   - **Client ID**: Google Ads API client ID
   - **Client Secret**: Google Ads API client secret
   - **Refresh Token**: OAuth refresh token
   - **Developer Token**: Google Ads developer token
   - **Customer ID** (optional): Default customer ID
5. Click **Save**

### 2. Associate Stores with Google Ads Account

1. In the **Credentials** page, find your Google Ads credential
2. Click the **Link** icon (🔗) next to the credential
3. In the modal:
   - Select a store from the dropdown
   - Click **Add** to associate it
   - Use the trash icon to remove associations
4. Click **X** to close the modal

**Note**: Not all stores need to have Google Ads accounts. Only associate stores that actually use Google Ads.

### 3. View Ad Spend Data

1. Navigate to **Google Ads** page in dashboard (or `/dashboard/google-ads`)
2. Use filters to narrow down data:
   - Select a specific Google Ads account (or "All Accounts")
   - Select a specific store (or "All Stores")
   - Set date range
3. View summary metrics and detailed daily data

### 4. Import Ad Spend Data

Ad spend data can be imported via the API:

```bash
POST /api/google-ads/spend
{
  "credentialId": 1,
  "storeId": 5,
  "date": "2024-01-15",
  "spend": 1250.50,
  "impressions": 50000,
  "clicks": 1250,
  "conversions": 45,
  "metadata": { /* optional additional data */ }
}
```

The API automatically calculates:
- Cost Per Click (CPC) = spend / clicks
- Click-Through Rate (CTR) = (clicks / impressions) * 100
- Conversion Rate = (conversions / clicks) * 100

## Data Model

### Google Ads Credentials
Stored in `credentials` table with `provider_type = 'google-ads'`:
- Encrypted fields: `clientId`, `clientSecret`, `refreshToken`, `developerToken`
- Metadata: `customerId` (optional)

### Store Associations
- Many-to-many relationship
- One Google Ads account can be associated with multiple stores
- One store can be associated with multiple Google Ads accounts (if needed)
- Not all stores have Google Ads accounts

### Ad Spend Data
- Daily granularity (one row per credential + store + date)
- Tracks core metrics: spend, impressions, clicks, conversions
- Calculates derived metrics: CPC, CTR, conversion rate
- Supports metadata for additional campaign-level data

## Security

- All credential fields are encrypted at rest using AES-256-GCM
- Same encryption key (`CREDENTIALS_ENCRYPTION_KEY`) used for all credentials
- API endpoints require authentication
- Store associations are validated (credential must be google-ads type)

## Future Enhancements

Potential improvements:
1. Automated data sync from Google Ads API
2. Campaign-level breakdown
3. ROI calculations (revenue from orders vs ad spend)
4. Charts and visualizations for trends
5. Budget alerts and notifications
6. A/B test tracking

## Testing

To test the implementation:

1. **Create a Google Ads credential**:
   ```bash
   # Use the UI or API
   POST /api/credentials
   {
     "providerType": "google-ads",
     "name": "Test Account",
     "code": "test-google-ads",
     "credentials": {
       "clientId": "test-client-id",
       "clientSecret": "test-secret",
       "refreshToken": "test-token",
       "developerToken": "test-dev-token"
     }
   }
   ```

2. **Associate with a store**:
   ```bash
   POST /api/google-ads/store-associations
   {
     "credentialId": 1,
     "storeId": 1
   }
   ```

3. **Add ad spend data**:
   ```bash
   POST /api/google-ads/spend
   {
     "credentialId": 1,
     "storeId": 1,
     "date": "2024-01-15",
     "spend": 100.00,
     "impressions": 10000,
     "clicks": 100,
     "conversions": 5
   }
   ```

4. **View in UI**: Navigate to `/dashboard/google-ads` and verify data appears

