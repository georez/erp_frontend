import { BACKEND_URL } from './src/utils/backend.js';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // `next build` also writes a self-contained server to .next/standalone (server.js plus only the node_modules
  // files the app uses) for the Docker image; see Dockerfile. `npm run dev` is unaffected.
  output: 'standalone',
  experimental: {
    // A request's body the proxy (src/proxy.js) passes on whole: a migration file of up to 50 MB (the backend's
    // MigrationService.MAX_FILE_BYTES), with room to spare so a larger one reaches the backend to be refused by size.
    // The default is 10 MB.
    proxyClientMaxBodySize: '51mb',
    // How long the /api rewrite waits for the backend: checking or importing a large migration file takes minutes. The
    // default is 30 s; Apache's ProxyTimeout (deploy/apache/erp.conf) is the same 600 s.
    proxyTimeout: 600_000,
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        // Passes the browser's headers on unchanged, including Apache's X-Forwarded-For.
        // Fixed at build time: BACKEND_URL must be set for `next build` (see src/utils/backend.js).
        destination: `${BACKEND_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
