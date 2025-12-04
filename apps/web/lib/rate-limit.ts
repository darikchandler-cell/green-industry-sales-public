/**
 * Rate Limiting Utility
 * 
 * Simple in-memory rate limiting for API routes.
 * For production at scale, consider using Redis-based solution.
 */

interface RateLimitStore {
  [key: string]: {
    count: number;
    resetTime: number;
  };
}

const store: RateLimitStore = {};

/**
 * Rate limit configuration
 */
export interface RateLimitConfig {
  windowMs: number; // Time window in milliseconds
  maxRequests: number; // Maximum requests per window
  identifier?: (req: Request) => string; // Custom identifier function
}

/**
 * Default rate limit: 100 requests per 15 minutes per IP
 */
const DEFAULT_CONFIG: RateLimitConfig = {
  windowMs: 15 * 60 * 1000, // 15 minutes
  maxRequests: 100,
};

/**
 * Get client identifier (IP address or user ID)
 */
function getIdentifier(req: Request, config: RateLimitConfig): string {
  if (config.identifier) {
    return config.identifier(req);
  }
  
  // Default: Use IP address from headers
  const forwarded = req.headers.get('x-forwarded-for');
  const ip = forwarded ? forwarded.split(',')[0].trim() : 
             req.headers.get('x-real-ip') || 
             'unknown';
  return ip;
}

/**
 * Check if request should be rate limited
 * Returns null if allowed, or a Response with 429 if rate limited
 */
export function rateLimit(
  req: Request,
  config: Partial<RateLimitConfig> = {}
): { allowed: boolean; remaining: number; resetTime: number } | null {
  const finalConfig = { ...DEFAULT_CONFIG, ...config };
  const identifier = getIdentifier(req, finalConfig);
  const now = Date.now();
  
  // Clean up old entries (simple cleanup every 100 requests)
  if (Math.random() < 0.01) {
    Object.keys(store).forEach(key => {
      if (store[key].resetTime < now) {
        delete store[key];
      }
    });
  }
  
  const entry = store[identifier];
  
  // No entry or window expired
  if (!entry || entry.resetTime < now) {
    store[identifier] = {
      count: 1,
      resetTime: now + finalConfig.windowMs,
    };
    return {
      allowed: true,
      remaining: finalConfig.maxRequests - 1,
      resetTime: now + finalConfig.windowMs,
    };
  }
  
  // Check if limit exceeded
  if (entry.count >= finalConfig.maxRequests) {
    return {
      allowed: false,
      remaining: 0,
      resetTime: entry.resetTime,
    };
  }
  
  // Increment count
  entry.count++;
  return {
    allowed: true,
    remaining: finalConfig.maxRequests - entry.count,
    resetTime: entry.resetTime,
  };
}

/**
 * Rate limit middleware for Next.js API routes
 */
export function createRateLimitMiddleware(config: Partial<RateLimitConfig> = {}) {
  return async (req: Request): Promise<Response | null> => {
    const result = rateLimit(req, config);
    
    if (!result) {
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'Rate limit check failed' 
        }),
        { 
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }
    
    if (!result.allowed) {
      const retryAfter = Math.ceil((result.resetTime - Date.now()) / 1000);
      return new Response(
        JSON.stringify({ 
          success: false, 
          error: 'Too many requests. Please try again later.',
          retryAfter,
        }),
        { 
          status: 429,
          headers: { 
            'Content-Type': 'application/json',
            'Retry-After': retryAfter.toString(),
            'X-RateLimit-Limit': (config.maxRequests || DEFAULT_CONFIG.maxRequests).toString(),
            'X-RateLimit-Remaining': '0',
            'X-RateLimit-Reset': result.resetTime.toString(),
          },
        }
      );
    }
    
    // Add rate limit headers to response
    // Note: We can't modify response headers in middleware, so we'll handle this in API routes
    return null; // Allow request to proceed
  };
}


