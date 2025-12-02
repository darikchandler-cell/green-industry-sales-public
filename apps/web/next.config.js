/** @type {import('next').NextConfig} */
const { withSentryConfig } = require('@sentry/nextjs');
const { execSync } = require('child_process');

// Get git version at build time
function getGitVersion() {
  try {
    // Try to get the latest tag, or fall back to short commit hash
    const version = execSync('git describe --tags --always --dirty', { encoding: 'utf-8' }).trim();
    return version;
  } catch (error) {
    try {
      // Fallback to short commit hash
      const version = execSync('git rev-parse --short HEAD', { encoding: 'utf-8' }).trim();
      return version;
    } catch (fallbackError) {
      // If git is not available, return 'unknown'
      return 'unknown';
    }
  }
}

const nextConfig = {
  // Ensure CSS is properly processed
  experimental: {
    optimizeCss: false,
  },
  // Inject git version as environment variable
  env: {
    NEXT_PUBLIC_GIT_VERSION: getGitVersion(),
  },
  // Ensure PostCSS is used for CSS processing
  webpack: (config, { isServer }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
      };
    }
    return config;
  },
}

// Only wrap with Sentry if DSN is configured
const sentryOptions = {
  // For all available options, see:
  // https://github.com/getsentry/sentry-webpack-plugin#options
  
  // Suppresses source map uploading logs during build
  silent: true,
  
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  
  // Only upload source maps in production
  widenClientFileUpload: true,
  hideSourceMaps: true,
  disableLogger: true,
};

// Export with Sentry if DSN is configured, otherwise export regular config
module.exports = (process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN)
  ? withSentryConfig(nextConfig, sentryOptions)
  : nextConfig;

