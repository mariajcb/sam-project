import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto'
import type { NextApiRequest } from 'next'

import { SECURITY_CONFIG } from './security/config'

interface CSRFTokenResult {
  isValid: boolean
  error?: string
  submissionId?: string
  issuedAt?: number
}

const SESSION_COOKIE = SECURITY_CONFIG.csrf.cookieName

function getSecret(): string {
  const secret = process.env.CSRF_SECRET || process.env.SANITY_API_WRITE_TOKEN
  if (!secret || secret.length < 32) {
    throw new Error('CSRF_SECRET must be set to at least 32 characters')
  }
  return secret
}

function sign(value: string, purpose: string): string {
  return createHmac('sha256', getSecret())
    .update(`${purpose}:${value}`)
    .digest('base64url')
}

function secureEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left)
  const rightBuffer = Buffer.from(right)
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  )
}

export function issueCSRFToken(): {
  token: string
  cookieValue: string
  maxAgeSeconds: number
} {
  const sessionId = randomBytes(32).toString('base64url')
  const issuedAt = Date.now()
  const nonce = randomBytes(32).toString('base64url')
  const payload = `${sessionId}.${issuedAt}.${nonce}`

  return {
    token: `${issuedAt}.${nonce}.${sign(payload, 'token')}`,
    cookieValue: `${sessionId}.${sign(sessionId, 'session')}`,
    maxAgeSeconds: Math.floor(SECURITY_CONFIG.csrf.tokenTtlMs / 1000),
  }
}

export async function validateCSRFToken(
  req: Pick<NextApiRequest, 'cookies'>,
  token: unknown,
  isSubmissionAlreadyUsed: (submissionId: string) => Promise<boolean>,
): Promise<CSRFTokenResult> {
  if (typeof token !== 'string') {
    return { isValid: false, error: 'Missing CSRF token' }
  }

  const cookie = req.cookies[SESSION_COOKIE]
  const [sessionId, sessionSignature, ...extraCookieParts] =
    typeof cookie === 'string' ? cookie.split('.') : []
  if (!sessionId || !sessionSignature || extraCookieParts.length > 0) {
    return { isValid: false, error: 'Missing CSRF session' }
  }

  if (!secureEqual(sessionSignature, sign(sessionId, 'session'))) {
    return { isValid: false, error: 'Invalid CSRF session' }
  }

  const [issuedAtValue, nonce, signature, ...extraParts] = token.split('.')
  if (
    !issuedAtValue ||
    !nonce ||
    !signature ||
    extraParts.length > 0 ||
    !/^\d+$/.test(issuedAtValue)
  ) {
    return { isValid: false, error: 'Invalid CSRF token' }
  }

  const payload = `${sessionId}.${issuedAtValue}.${nonce}`
  if (!secureEqual(signature, sign(payload, 'token'))) {
    return { isValid: false, error: 'Invalid CSRF token' }
  }

  const issuedAt = Number(issuedAtValue)
  const now = Date.now()
  if (
    !Number.isSafeInteger(issuedAt) ||
    issuedAt > now + SECURITY_CONFIG.csrf.clockSkewMs ||
    now - issuedAt > SECURITY_CONFIG.csrf.tokenTtlMs
  ) {
    return { isValid: false, error: 'Expired CSRF token' }
  }

  const submissionId = `contact-${createHash('sha256').update(nonce).digest('hex')}`
  if (await isSubmissionAlreadyUsed(submissionId)) {
    return { isValid: false, error: 'CSRF token already used' }
  }

  return { isValid: true, submissionId, issuedAt }
}

export { SESSION_COOKIE }
