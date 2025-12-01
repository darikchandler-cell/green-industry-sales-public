/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ensure CSS is properly processed
  experimental: {
    optimizeCss: false,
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

module.exports = nextConfig

