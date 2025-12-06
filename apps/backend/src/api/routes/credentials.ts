/**
 * POST /credentials/:id/test
 * Test credential connection
 */
router.post('/:id/test', async (req: Request, res: Response) => {
  const id = parseInt(req.params.id);
  
  if (isNaN(id)) {
    throw new ValidationError('Invalid credential ID');
  }
  
  // Get credential
  const credential = await queryOne<Credential & { encryptedData: string }>(
    `SELECT 
      id, provider_type as "providerType", code, 
      encrypted_data as "encryptedData", metadata
    FROM credentials
    WHERE id = $1`,
    [id]
  );
  
  if (!credential) {
    throw new APIError('Credential not found', 404);
  }
  
  try {
    // Decrypt credentials INSIDE try/catch so we don't crash on 500
    const decrypted = await decryptCredentials(credential.encryptedData);
    
    let connected = false;
    let error: string | undefined;
    
    // Test connection based on provider
    switch (credential.providerType) {
      case 'woocommerce': {
        const { fetchOrders } = await import('../../sources/woocommerce.js');
        // Try to fetch 1 order
        await fetchOrders(
          {
            url: decrypted.baseUrl as string,
            consumerKey: decrypted.consumerKey as string,
            consumerSecret: decrypted.consumerSecret as string,
            code: credential.code,
          },
          new Date(Date.now() - 24 * 60 * 60 * 1000), // last 24h
          new Date()
        );
        connected = true;
        break;
      }
      
      case 'shopify': {
        const { fetchOrders } = await import('../../sources/shopify.js');
        // Try to fetch 1 order
        await fetchOrders(
          {
            shop: decrypted.shop as string,
            accessToken: decrypted.accessToken as string,
            code: credential.code,
          },
          new Date(Date.now() - 24 * 60 * 60 * 1000),
          new Date()
        );
        connected = true;
        break;
      }
      
      case 'amazon': {
        const { fetchOrders } = await import('../../sources/amazon.js');
        // Try to fetch orders
        await fetchOrders(
          {
            region: (credential.metadata as any)?.region || 'na',
            refreshToken: decrypted.refreshToken as string,
            clientId: decrypted.clientId as string,
            clientSecret: decrypted.clientSecret as string,
            code: credential.code,
          },
          new Date(Date.now() - 24 * 60 * 60 * 1000),
          new Date()
        );
        connected = true;
        break;
      }
      
      case 'walmart': {
        const { fetchOrders } = await import('../../sources/walmart.js');
        await fetchOrders(
          {
            clientId: decrypted.clientId as string,
            clientSecret: decrypted.clientSecret as string,
            code: credential.code,
          },
          new Date(Date.now() - 24 * 60 * 60 * 1000),
          new Date()
        );
        connected = true;
        break;
      }
      
      case 'stripe': {
        const { fetchStripePaymentLinks } = await import('../../sources/stripe.js');
        // Try to fetch payment links
        await fetchStripePaymentLinks(
          { apiKey: decrypted.apiKey as string },
          undefined,
          undefined
        );
        connected = true;
        break;
      }
      
      case 'shippo': {
        const { fetchShippoTransactions } = await import('../../sources/shippo.js');
        // Try to fetch recent transactions
        await fetchShippoTransactions(
          { apiKey: decrypted.apiKey as string },
          new Date(Date.now() - 24 * 60 * 60 * 1000),
          new Date()
        );
        connected = true;
        break;
      }
      
      case 'google-ads': {
        // Basic validation for now
        if (decrypted.customerId && decrypted.developerToken) {
          connected = true;
        } else {
          throw new Error('Missing required credentials');
        }
        break;
      }
      
      default:
        // Unknown provider
        connected = true; // Assume connected for now
    }
    
    res.json({
      success: true,
      data: {
        connected,
        error,
        lastChecked: new Date().toISOString(),
      },
    });
    
  } catch (err) {
    console.error('Credential test failed:', err);
    // Return a proper error response instead of crashing
    res.json({
      success: true, // The request succeeded, but the connection test failed
      data: {
        connected: false,
        error: err instanceof Error ? err.message : String(err),
        lastChecked: new Date().toISOString(),
      },
    });
  }
});
