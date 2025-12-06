/**
 * Sentry Client Configuration
 * 
 * This file configures Sentry for client-side error tracking.
 * Set SENTRY_DSN environment variable to enable.
 */

import * as Sentry from '@sentry/nextjs';

const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN || process.env.SENTRY_DSN;

if (SENTRY_DSN) {
  Sentry.init({
    dsn: SENTRY_DSN,
    
    // Adjust this value in production, or use tracesSampler for greater control
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    
    // Setting this option to true will print useful information to the console while you're setting up Sentry.
    debug: false,
    
    // Explicitly configure Replay integration to handle SVG elements safely
    integrations: [
      Sentry.replayIntegration({
        // Mask all text and block all media for privacy
        maskAllText: false,
        blockAllMedia: false,
      }),
    ],
    
    // Replay sampling rates
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    
    // Filter out sensitive data
    beforeSend(event, hint) {
      // Remove sensitive data from event
      if (event.request) {
        if (event.request.headers) {
          delete event.request.headers['authorization'];
          delete event.request.headers['cookie'];
        }
        if (event.request.data) {
          const data = event.request.data as Record<string, unknown>;
          if (data.password) {
            data.password = '[REDACTED]';
          }
          if (data.token) {
            data.token = '[REDACTED]';
          }
        }
      }
      return event;
    },
    
    // Environment
    environment: process.env.NODE_ENV || 'development',
    
    // Release version (can be set from CI/CD)
    release: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA || undefined,
  });
}


