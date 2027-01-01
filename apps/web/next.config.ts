import type { NextConfig } from 'next';

const apiOrigin = process.env.API_ORIGIN ?? (process.env.VERCEL ? undefined : 'http://127.0.0.1:4000');
if (!apiOrigin) throw new Error('API_ORIGIN is required on Vercel.');

const config: NextConfig = {
  transpilePackages: ['@drms/shared'],
  poweredByHeader: false,
  // The browser only ever talks to this domain, so Safari keeps the session cookie.
  rewrites: async () => [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }],
};

export default config;
