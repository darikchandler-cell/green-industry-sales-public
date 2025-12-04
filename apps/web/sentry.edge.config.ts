/**
 * Sentry Edge Configuration
 * 
 * This file configures Sentry for Edge runtime (middleware).
 * Set SENTRY_DSN environment variable to enable.
 */

import * as Sentry from '@sentry/nextjs';

const SENTRY_DSN = process.env.SENTRY_DSN;

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    
    // Adjust this value in production
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    
    // Filter out sensitive data
    beforeSend(event) {
      // Remove sensitive data from event
      if (event.request?.headers) {
        delete event.request.headers['authorization'];
        delete event.request.headers['cookie'];
      }
      return event;
    },
    
    // Environment
    environment: process.env.NODE_ENV || 'development',
  });
}


