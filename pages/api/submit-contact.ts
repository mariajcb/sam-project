import type { NextApiRequest, NextApiResponse } from 'next'

import {
  calculateSpamScore,
  isSpam,
  validateContactSubmission,
} from '../../lib/contact-validation'
import { validateCSRFToken } from '../../lib/csrf'
import { sendContactFormNotification } from '../../lib/email.service'
import {
  createCSRFTokenUse,
  createSecureDocument,
  getWriteClient,
  SanityDocumentConflictError,
} from '../../lib/sanity.client'
import {
  generateSubmissionHash,
  handleSecurityError,
  sanitizeInput,
} from '../../lib/security'
import { SECURITY_CONFIG } from '../../lib/security/config'
import { isRateLimited } from '../../lib/security/rate-limit'

interface SubmissionResponse {
  success?: boolean
  message?: string
  submissionId?: string
  error?: string
  details?: Record<string, string>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function getClientAddress(req: NextApiRequest): string {
  const forwardedFor = req.headers['x-forwarded-for']
  const address = Array.isArray(forwardedFor)
    ? forwardedFor[0]
    : forwardedFor?.split(',')[0]

  return sanitizeInput(
    address || req.socket?.remoteAddress || 'unknown',
    SECURITY_CONFIG.fields.ipAddress,
  )
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<SubmissionResponse>,
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' })
  }

  try {
    const body: unknown = req.body
    const csrfToken = isRecord(body) ? body.csrfToken : undefined
    const csrfResult = await validateCSRFToken(
      req,
      csrfToken,
      async (submissionId) => {
        const existingId = await getWriteClient().fetch<string | null>(
          '*[_id == $id][0]._id',
          { id: `csrf-${submissionId.slice('contact-'.length)}` },
        )
        return Boolean(existingId)
      },
    )
    if (!csrfResult.isValid || !csrfResult.issuedAt || !csrfResult.submissionId) {
      return res.status(403).json({
        error: 'Invalid or expired security token. Refresh the form and try again.',
      })
    }

    const elapsed = Date.now() - csrfResult.issuedAt
    if (elapsed < SECURITY_CONFIG.submission.minTimeMs) {
      return res.status(400).json({
        error: 'Please take your time filling out the form.',
      })
    }
    if (elapsed > SECURITY_CONFIG.submission.maxTimeMs) {
      return res.status(403).json({
        error: 'The security token expired. Refresh the form and try again.',
      })
    }

    const clientAddress = getClientAddress(req)
    if (isRateLimited(clientAddress)) {
      res.setHeader(
        'Retry-After',
        Math.ceil(SECURITY_CONFIG.rateLimit.windowMs / 1000),
      )
      return res.status(429).json({
        error: 'Too many contact submissions. Please try again in a minute.',
      })
    }

    const validation = validateContactSubmission(body)
    if (!validation.isValid || !validation.sanitizedData) {
      return res.status(400).json({
        error: 'Validation failed',
        details: validation.errors,
      })
    }

    const sanitizedData = validation.sanitizedData
    const submissionData = {
      _id: csrfResult.submissionId,
      name: sanitizedData.name,
      email: sanitizedData.email,
      subject: sanitizedData.subject,
      message: sanitizedData.message,
      submittedAt: new Date().toISOString(),
      status: isSpam(sanitizedData) ? 'spam' : 'new',
      submissionHash: generateSubmissionHash(sanitizedData, clientAddress),
      spamScore: calculateSpamScore(sanitizedData),
      securityFlags: isSpam(sanitizedData) ? ['suspicious_content'] : [],
      ipAddress: clientAddress,
      userAgent: sanitizeInput(
        req.headers['user-agent'] || '',
        SECURITY_CONFIG.fields.userAgent,
      ),
    } satisfies Record<string, unknown>

    if (!(await createCSRFTokenUse(csrfResult.submissionId))) {
      return res.status(403).json({
        error: 'This security token has already been used. Refresh the form and try again.',
      })
    }

    const result = await createSecureDocument(
      submissionData,
      'contactSubmission',
    )

    if (submissionData.status !== 'spam') {
      try {
        await sendContactFormNotification(result)
      } catch (emailError) {
        console.error(
          'Email sending failed:',
          emailError instanceof Error ? emailError.message : 'Unknown error',
        )
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Contact form submitted successfully',
      submissionId: result._id,
    })
  } catch (error) {
    if (error instanceof SanityDocumentConflictError) {
      return res.status(403).json({
        error: 'This security token has already been used. Refresh the form and try again.',
      })
    }

    const securityError = handleSecurityError(error, 'submit-contact')
    return res.status(500).json({
      error: 'Failed to submit contact form',
      message: securityError.message,
    })
  }
}

export const config = {
  api: {
    bodyParser: {
      sizeLimit: '16kb',
    },
  },
}
