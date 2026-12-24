import { createHash, createHmac } from 'node:crypto'

// Cloudflare R2 (S3-compatible) PDF storage (2026-12-24, Tanvir:
// Figma/external link-er bodole PDF). Dependency-free SigV4 presigning:
// the browser uploads/downloads DIRECTLY to/from R2 (fast, no Vercel
// body-size/bandwidth limits, R2 egress is free), the server only
// checks entitlement and mints short-lived URLs. The bucket stays
// private; raw object URLs are never exposed without a signature.
//
// Env (Vercel Project Settings / local .env, never committed):
//   R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
//   R2_ENDPOINT (optional override, tests/mock only)
// Without them the site works as before (external links); the admin
// PDF upload UI shows a Bangla "storage not configured" notice.

export const PDF_MAX_BYTES = 50 * 1024 * 1024
export const PDF_URL_TTL_SECONDS = 600 // 10 minutes

type R2Config = {
  accountId: string
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  endpoint: string
}

export function r2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID || ''
  const accessKeyId = process.env.R2_ACCESS_KEY_ID || ''
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY || ''
  const bucket = process.env.R2_BUCKET || ''
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) return null
  const endpoint = (process.env.R2_ENDPOINT ||
    `https://${accountId}.r2.cloudflarestorage.com`).replace(/\/+$/, '')
  return { accountId, accessKeyId, secretAccessKey, bucket, endpoint }
}
export const r2Configured = () => r2Config() !== null

const sha256Hex = (value: string) => createHash('sha256').update(value).digest('hex')
const hmac = (key: Buffer | string, value: string) =>
  createHmac('sha256', key).update(value).digest()

// RFC 3986 encoding as SigV4 requires (encodeURIComponent leaves !'()*).
const uriEncode = (value: string) =>
  encodeURIComponent(value).replace(/[!*'()]/g, (c) =>
    `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

function signingKey(secret: string, dateStamp: string) {
  const kDate = hmac(`AWS4${secret}`, dateStamp)
  const kRegion = hmac(kDate, 'auto')
  const kService = hmac(kRegion, 's3')
  return hmac(kService, 'aws4_request')
}

type PresignOptions = {
  method: 'GET' | 'PUT' | 'DELETE' | 'HEAD'
  key: string
  expiresSeconds?: number
  // Extra signed headers (lowercase names), e.g. content-type/length
  // on upload so the browser cannot PUT a different type/size.
  headers?: Record<string, string>
  // Response overrides for GET (content-disposition/type).
  query?: Record<string, string>
  now?: Date
}

// SigV4 query-string presigned URL for one R2 object.
export function presignR2(config: R2Config, options: PresignOptions): string {
  const now = options.now ?? new Date()
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '')
  const dateStamp = amzDate.slice(0, 8)
  const host = new URL(config.endpoint).host
  const headers: Record<string, string> = { host, ...(options.headers ?? {}) }
  const signedHeaders = Object.keys(headers).sort().join(';')
  const canonicalHeaders = Object.keys(headers).sort()
    .map((name) => `${name}:${headers[name].trim()}\n`).join('')
  const query: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${config.accessKeyId}/${dateStamp}/auto/s3/aws4_request`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(options.expiresSeconds ?? PDF_URL_TTL_SECONDS),
    'X-Amz-SignedHeaders': signedHeaders,
    ...(options.query ?? {}),
  }
  const canonicalQuery = Object.keys(query).sort()
    .map((name) => `${uriEncode(name)}=${uriEncode(query[name])}`).join('&')
  const canonicalUri = `/${uriEncode(config.bucket)}/${options.key.split('/').map(uriEncode).join('/')}`
  const canonicalRequest = [
    options.method, canonicalUri, canonicalQuery, canonicalHeaders,
    signedHeaders, 'UNSIGNED-PAYLOAD',
  ].join('\n')
  const scope = `${dateStamp}/auto/s3/aws4_request`
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n')
  const signature = createHmac('sha256', signingKey(config.secretAccessKey, dateStamp))
    .update(stringToSign).digest('hex')
  return `${config.endpoint}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`
}

export const pdfObjectKey = (bookId: string, chapterId: string, uuid: string) =>
  `pdfs/${bookId}/${chapterId}/${uuid}.pdf`

// Presigned direct browser -> R2 upload. Content-Type/Length are
// signed, so the PUT must be exactly this PDF size/type.
export function presignPdfUpload(config: R2Config, key: string, size: number) {
  return presignR2(config, {
    method: 'PUT', key, expiresSeconds: 900,
    headers: { 'content-type': 'application/pdf', 'content-length': String(size) },
  })
}

// Presigned student read: inline for the viewer, attachment for the
// ডাউনলোড button. Range requests (PDF.js) work against R2 directly.
export function presignPdfRead(
  config: R2Config, key: string, filename: string, download: boolean,
) {
  const safeName = filename.replace(/[^\w. -]+/g, '_').slice(0, 120) || 'chapter.pdf'
  return presignR2(config, {
    method: 'GET', key, expiresSeconds: PDF_URL_TTL_SECONDS,
    query: {
      'response-content-type': 'application/pdf',
      'response-content-disposition':
        `${download ? 'attachment' : 'inline'}; filename="${safeName}"`,
    },
  })
}

// Server-side object check after upload: size + %PDF magic bytes.
// Returns true only for a real PDF of the declared size.
export async function verifyUploadedPdf(
  config: R2Config, key: string, expectedSize: number,
): Promise<boolean> {
  try {
    const headUrl = presignR2(config, { method: 'HEAD', key, expiresSeconds: 300 })
    const head = await fetch(headUrl, { method: 'HEAD' })
    if (!head.ok) return false
    const size = Number(head.headers.get('content-length'))
    if (!Number.isFinite(size) || size !== expectedSize || size > PDF_MAX_BYTES)
      return false
    const rangeUrl = presignR2(config, { method: 'GET', key, expiresSeconds: 300 })
    const head5 = await fetch(rangeUrl, { headers: { Range: 'bytes=0-4' } })
    if (!head5.ok) return false
    const bytes = Buffer.from(await head5.arrayBuffer())
    return bytes.subarray(0, 5).toString('latin1') === '%PDF-'
  } catch {
    return false
  }
}

// Best-effort delete (replace/remove/book-delete cleanup). Never throws:
// a leftover object costs ~nothing and must not block the admin action.
export async function deletePdfObject(config: R2Config, key: string): Promise<void> {
  try {
    const url = presignR2(config, { method: 'DELETE', key, expiresSeconds: 300 })
    await fetch(url, { method: 'DELETE' })
  } catch { /* best-effort */ }
}
