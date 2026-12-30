import { validateEmail } from './email-validation'
import { SECURITY_CONFIG } from './security/config'

export interface ContactSubmissionRequest {
  name: string
  email: string
  subject: string
  message: string
  honeypot?: string
  csrfToken?: string
}

export interface ContactSubmissionData
  extends Omit<ContactSubmissionRequest, 'csrfToken' | 'honeypot'> {
  ipAddress?: string
  userAgent?: string
}

export interface ContactValidationResult {
  isValid: boolean
  errors: Record<string, string>
  sanitizedData?: ContactSubmissionData
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function sanitizeContactInput(value: string): string {
  return value
    .trim()
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
}

export function validateContactSubmission(
  input: unknown,
): ContactValidationResult {
  const errors: Record<string, string> = {}
  const sanitizedData: Partial<ContactSubmissionData> = {}

  if (!isRecord(input)) {
    return {
      isValid: false,
      errors: { form: 'Invalid submission format' },
    }
  }

  const fields = [
    ['name', SECURITY_CONFIG.fields.name],
    ['subject', SECURITY_CONFIG.fields.subject],
    ['message', SECURITY_CONFIG.fields.message],
  ] as const

  for (const [field, limits] of fields) {
    const value = input[field]
    if (typeof value !== 'string' || !value.trim()) {
      errors[field] = `${field[0].toUpperCase()}${field.slice(1)} is required`
      continue
    }

    if (value.trim().length > limits.max) {
      errors[field] = `${field[0].toUpperCase()}${field.slice(1)} must be no more than ${limits.max} characters`
      continue
    }

    const sanitized = sanitizeContactInput(value)
    if (sanitized.length < limits.min) {
      errors[field] = `${field[0].toUpperCase()}${field.slice(1)} must be at least ${limits.min} characters`
    } else if (/[<>"'&]/.test(sanitized)) {
      errors[field] = `${field[0].toUpperCase()}${field.slice(1)} contains invalid characters`
    } else {
      sanitizedData[field] = sanitized
    }
  }

  const email = input.email
  if (typeof email !== 'string') {
    errors.email = 'Email is required'
  } else {
    const emailResult = validateEmail(email)
    if (!emailResult.isValid) {
      errors.email = emailResult.errors[0] || 'Invalid email'
    } else {
      sanitizedData.email = emailResult.sanitizedEmail
    }
  }

  if (
    input.honeypot !== undefined &&
    (typeof input.honeypot !== 'string' || input.honeypot.trim() !== '')
  ) {
    errors.honeypot = 'Spam detected'
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    sanitizedData:
      Object.keys(errors).length === 0
        ? (sanitizedData as ContactSubmissionData)
        : undefined,
  }
}

export function calculateSpamScore(data: ContactSubmissionData): number {
  let score = 0

  if (/[0-9,]/.test(data.name)) score += 20

  const subject = data.subject.toLowerCase()
  if (subject.includes('viagra') || subject.includes('casino') || subject.includes('loan')) {
    score += 30
  }
  if (subject.includes('$$') || subject.includes('make money')) score += 25

  const message = data.message.toLowerCase()
  if (message.includes('click here') || message.includes('buy now')) score += 20
  if (message.includes('http://') || message.includes('https://')) score += 15

  const domain = data.email.split('@')[1]?.toLowerCase()
  if (domain && SECURITY_CONFIG.email.blockedDomains.includes(domain)) score += 40

  return Math.min(score, 100)
}

export function isSpam(data: ContactSubmissionData): boolean {
  return calculateSpamScore(data) >= 50
}
