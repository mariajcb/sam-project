import { createHash } from 'crypto'

import { SECURITY_CONFIG } from './security/config'

export function sanitizeInput(input: string, maxLength: number = 1000): string {
  if (typeof input !== 'string') return ''

  return input
    .trim()
    .slice(0, maxLength)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
}

export function generateSubmissionHash(
  data: { name: string; email: string; subject: string; message: string },
  ipAddress: string,
): string {
  return createHash('sha256')
    .update(`${data.name}|${data.email}|${data.subject}|${data.message}|${ipAddress}`)
    .digest('hex')
}

export function validateEnvironmentVariables(): {
  isValid: boolean
  errors: string[]
} {
  const requiredVars = [
    'SANITY_API_WRITE_TOKEN',
    'SANITY_CONTACT_WEBHOOK_SECRET',
    'NEXT_PUBLIC_SANITY_PROJECT_ID',
    'NEXT_PUBLIC_SANITY_DATASET',
  ]
  const errors = requiredVars
    .filter((name) => !process.env[name])
    .map((name) => `Missing required environment variable: ${name}`)

  const writeToken = process.env.SANITY_API_WRITE_TOKEN
  if (writeToken && writeToken.length < 20) {
    errors.push('SANITY_API_WRITE_TOKEN appears to be invalid (too short)')
  }

  const webhookSecret = process.env.SANITY_CONTACT_WEBHOOK_SECRET
  if (webhookSecret && webhookSecret.length < 16) {
    errors.push('SANITY_CONTACT_WEBHOOK_SECRET appears to be invalid (too short)')
  }

  return { isValid: errors.length === 0, errors }
}

export function handleSecurityError(
  error: unknown,
  context: string,
): { message: string; logLevel: 'info' | 'warn' | 'error' } {
  console.error(`Security error in ${context}:`, error)

  const errorMessage = error instanceof Error ? error.message : ''
  const logLevel =
    /validation|rate limit/i.test(errorMessage)
      ? 'warn'
      : /spam|suspicious/i.test(errorMessage)
        ? 'info'
        : 'error'

  return {
    message: 'An error occurred while processing your request',
    logLevel,
  }
}

export { SECURITY_CONFIG }
