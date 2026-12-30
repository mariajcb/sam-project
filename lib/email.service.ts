/**
 * Secure email service for contact form notifications
 * Provides email sending with validation, rate limiting, and security measures
 */

import { validateEmail } from './email-validation'
import { sanitizeInput } from './security'
import { SECURITY_CONFIG } from './security/config'

export interface EmailData {
  to: string
  from: string
  subject: string
  message: string
  name: string
  email: string
  submissionId: string
}

export interface EmailResult {
  success: boolean
  messageId?: string
  error?: string
}

export interface EmailConfig {
  fromEmail: string
  toEmail: string
  subjectPrefix: string
  rateLimitPerHour: number
}

interface ContactSubmissionEmailSource {
  _id?: string
  subject?: unknown
  message?: unknown
  name?: unknown
  email?: unknown
}

// Default email configuration
export const DEFAULT_EMAIL_CONFIG: EmailConfig = {
  fromEmail: process.env.CONTACT_FROM_EMAIL || 'onboarding@resend.dev',
  toEmail: process.env.CONTACT_TO_EMAIL || 'contact@yourdomain.com',
  subjectPrefix: '[Contact Form]',
  rateLimitPerHour: SECURITY_CONFIG.email.rateLimitPerHour,
}

// In-memory rate limiter for email sending
class EmailRateLimiter {
  private emails: Map<string, number[]> = new Map()

  isAllowed(recipient: string, maxPerHour: number): boolean {
    const now = Date.now()
    const oneHour = 60 * 60 * 1000

    if (!this.emails.has(recipient)) {
      this.emails.set(recipient, [now])
      return true
    }

    const timestamps = this.emails.get(recipient)!
    const recentEmails = timestamps.filter((time) => now - time < oneHour)

    if (recentEmails.length >= maxPerHour) {
      return false
    }

    recentEmails.push(now)
    this.emails.set(recipient, recentEmails)
    return true
  }
}

const emailRateLimiter = new EmailRateLimiter()

/**
 * Validate email data for security
 */
export function validateEmailData(data: EmailData): {
  isValid: boolean
  errors: string[]
} {
  const errors: string[] = []

  if (!validateEmail(data.to).isValid) {
    errors.push('Invalid recipient email address')
  }
  if (!validateEmail(data.from).isValid) {
    errors.push('Invalid sender email address')
  }
  if (!validateEmail(data.email).isValid) {
    errors.push('Invalid contact email address')
  }

  // Validate content length
  if (data.subject.length > SECURITY_CONFIG.fields.subject.max) {
    errors.push('Subject too long')
  }
  if (data.message.length > SECURITY_CONFIG.fields.message.max) {
    errors.push('Message too long')
  }
  if (data.name.length > SECURITY_CONFIG.fields.name.max) {
    errors.push('Name too long')
  }

  // Check for suspicious content
  const suspiciousPatterns = [
    /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
    /javascript:/gi,
    /on\w+\s*=/gi,
    /data:text\/html/gi,
  ]

  const content = `${data.subject} ${data.message} ${data.name}`.toLowerCase()
  for (const pattern of suspiciousPatterns) {
    if (pattern.test(content)) {
      errors.push('Suspicious content detected')
      break
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
  }
}

/**
 * Sanitize email content
 */
export function sanitizeEmailContent(data: EmailData): EmailData {
  return {
    ...data,
    subject: sanitizeInput(data.subject, SECURITY_CONFIG.fields.subject.max),
    message: sanitizeInput(data.message, SECURITY_CONFIG.fields.message.max),
    name: sanitizeInput(data.name, SECURITY_CONFIG.fields.name.max),
    email: sanitizeInput(data.email, SECURITY_CONFIG.fields.email.max),
  }
}

/**
 * Generate email HTML content
 */
export function generateEmailHTML(data: EmailData): string {
  const sanitizedData = sanitizeEmailContent(data)

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>New Contact Form Submission</title>
    </head>
    <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333;">
      <div style="max-width: 600px; margin: 0 auto; padding: 20px;">
        <h2 style="color: #2c3e50;">New Contact Form Submission</h2>
        
        <div style="background: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3 style="margin-top: 0; color: #495057;">Contact Information</h3>
          <p><strong>Name:</strong> ${sanitizedData.name}</p>
          <p><strong>Email:</strong> ${sanitizedData.email}</p>
          <p><strong>Subject:</strong> ${sanitizedData.subject}</p>
        </div>
        
        <div style="background: #fff; padding: 20px; border: 1px solid #dee2e6; border-radius: 8px;">
          <h3 style="margin-top: 0; color: #495057;">Message</h3>
          <p style="white-space: pre-wrap;">${sanitizedData.message}</p>
        </div>
        
        <div style="margin-top: 20px; padding: 15px; background: #e9ecef; border-radius: 8px; font-size: 12px; color: #6c757d;">
          <p><strong>Submission ID:</strong> ${sanitizedData.submissionId}</p>
          <p><strong>Received:</strong> ${new Date().toISOString()}</p>
        </div>
      </div>
    </body>
    </html>
  `
}

/**
 * Generate email text content
 */
export function generateEmailText(data: EmailData): string {
  const sanitizedData = sanitizeEmailContent(data)

  return `
New Contact Form Submission

Contact Information:
- Name: ${sanitizedData.name}
- Email: ${sanitizedData.email}
- Subject: ${sanitizedData.subject}

Message:
${sanitizedData.message}

---
Submission ID: ${sanitizedData.submissionId}
Received: ${new Date().toISOString()}
  `.trim()
}

import { Resend } from 'resend'

// Initialize Resend client
const resend = new Resend(process.env.RESEND_API_KEY_SAM)

/**
 * Send email notification using Resend
 */
export async function sendEmailNotification(
  data: EmailData,
  config: EmailConfig = DEFAULT_EMAIL_CONFIG,
): Promise<EmailResult> {
  try {
    // Rate limiting
    if (!emailRateLimiter.isAllowed(config.toEmail, config.rateLimitPerHour)) {
      return {
        success: false,
        error: 'Email rate limit exceeded',
      }
    }

    // Validate email data
    const validation = validateEmailData(data)
    if (!validation.isValid) {
      return {
        success: false,
        error: `Email validation failed: ${validation.errors.join(', ')}`,
      }
    }

    // Prepare email content
    const emailData = {
      to: config.toEmail,
      from: config.fromEmail,
      subject: `${config.subjectPrefix} ${data.subject}`,
      message: data.message,
      name: data.name,
      email: data.email,
      submissionId: data.submissionId,
    }

    // Generate email content
    const htmlContent = generateEmailHTML(emailData)
    const textContent = generateEmailText(emailData)

    // Send email via Resend SDK

    const { data: result, error } = await resend.emails.send({
      from: emailData.from,
      to: [emailData.to],
      subject: emailData.subject,
      html: htmlContent,
      text: textContent,
    })

    if (error) {
      console.error('[Email Service] Resend error:', error)
      return {
        success: false,
        error: error.message || 'Failed to send email via Resend',
      }
    }

    console.log('[Email Service] Email sent successfully via Resend:', {
      to: emailData.to,
      subject: emailData.subject,
      submissionId: emailData.submissionId,
      messageId: result?.id,
    })

    return {
      success: true,
      messageId: result?.id || `email_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    }
  } catch (error) {
    console.error('[Email Service] Failed to send email:', error)
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    }
  }
}

/**
 * Send contact form notification
 */
export async function sendContactFormNotification(
  submission: ContactSubmissionEmailSource,
  config: EmailConfig = DEFAULT_EMAIL_CONFIG,
): Promise<EmailResult> {
  if (
    typeof submission.subject !== 'string' ||
    typeof submission.message !== 'string' ||
    typeof submission.name !== 'string' ||
    typeof submission.email !== 'string' ||
    typeof submission._id !== 'string'
  ) {
    return {
      success: false,
      error: 'Contact submission is missing required email fields',
    }
  }

  const emailData: EmailData = {
    to: config.toEmail,
    from: config.fromEmail,
    subject: submission.subject,
    message: submission.message,
    name: submission.name,
    email: submission.email,
    submissionId: submission._id,
  }

  return sendEmailNotification(emailData, config)
}
