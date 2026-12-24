import type { NextConfig } from 'next'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(__filename)

const isDev = process.env.NODE_ENV === 'development'
// Set SMART_HSC_FORCE_HTTPS=1 only when the site is actually served over
// HTTPS (behind a TLS-terminating proxy/host): it adds HSTS and
// upgrade-insecure-requests. On plain-http localhost those would break
// or lock the browser into https for the host.
const forceHttps = process.env.SMART_HSC_FORCE_HTTPS === '1'

// script-src needs 'unsafe-inline' for Next's inline bootstrap scripts
// and the fixed theme script in layout.tsx (no user-editable script is
// rendered anywhere). Dev additionally needs 'unsafe-eval' + ws: for HMR.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  // R2 presigned upload/view/download go browser->Cloudflare directly.
  `connect-src 'self' https://*.r2.cloudflarestorage.com${isDev ? ' ws: wss:' : ''}`,
  // PDF.js viewer worker (bundled asset, lazy-loaded on /pdf-viewer).
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(forceHttps ? ['upgrade-insecure-requests'] : []),
].join('; ')

const securityHeaders = [
  { key: 'Content-Security-Policy', value: csp },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=()',
  },
  ...(forceHttps
    ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' }]
    : []),
]

const nextConfig: NextConfig = {
  turbopack: {
    root: path.resolve(dirname),
  },
  poweredByHeader: false,
  // Prerender source maps add ~100 MB per static build worker
  enablePrerenderSourceMaps: false,
  experimental: {
    // Caps static build workers (~250-380 MB each) to lower `next build` peak memory
    cpus: 2,
  },
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
}

export default nextConfig
