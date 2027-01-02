import type { NextConfig } from 'next';

const apiOrigin = process.env.API_ORIGIN ?? (process.env.VERCEL ? undefined : 'http://127.0.0.1:4000');
if (!apiOrigin) throw new Error('API_ORIGIN is required on Vercel.');

/**
 * Pages are the same file for everybody, and one of them opens from the phone, so scripts cannot
 * carry a password made for each visit. Inline scripts stay allowed; scripts of other sites do not.
 */
const google = 'https://*.googleapis.com https://*.gstatic.com';
const policy = [
  "default-src 'self'",
  // WebAssembly reads the QR codes.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' ${google}`,
  `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
  `img-src 'self' data: blob: ${google} https://*.google.com https://*.googleusercontent.com`,
  "font-src 'self' https://fonts.gstatic.com",
  `connect-src 'self' data: blob: ${google} https://*.google.com`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

const headers = [
  // Development needs eval and a socket of its own.
  ...(process.env.NODE_ENV === 'production' ? [{ key: 'Content-Security-Policy', value: policy }] : []),
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  // Google checks which site uses the map key, so the site is told, but never the page.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(self), microphone=(), payment=()' },
];

const config: NextConfig = {
  transpilePackages: ['@drms/shared'],
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers }],
  // The browser only ever talks to this domain, so Safari keeps the session cookie.
  rewrites: async () => [{ source: '/api/:path*', destination: `${apiOrigin}/api/:path*` }],
};

export default config;
