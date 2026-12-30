import { useCallback, useEffect, useRef, useState } from 'react'

import {
  sanitizeContactInput,
  validateContactSubmission,
} from '../lib/contact-validation'
import { SECURITY_CONFIG } from '../lib/security/config'
import Button from './Button'

interface FormData {
  name: string
  email: string
  subject: string
  message: string
  honeypot: string // Hidden field for spam detection
  csrfToken: string
}

type FormErrors = Record<string, string | undefined>

function hasCSRFToken(value: unknown): value is { token: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'token' in value &&
    typeof value.token === 'string'
  )
}

async function requestCSRFToken(): Promise<string> {
  const response = await fetch('/api/csrf-token', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new Error('Failed to obtain security token')
  }

  const data: unknown = await response.json()
  if (!hasCSRFToken(data)) {
    throw new Error('Invalid security token response')
  }
  return data.token
}

export default function ContactForm() {
  const [formData, setFormData] = useState<FormData>({
    name: '',
    email: '',
    subject: '',
    message: '',
    honeypot: '',
    csrfToken: '',
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<
    'idle' | 'success' | 'error'
  >('idle')
  const [submitMessage, setSubmitMessage] = useState('')
  const formStartTime = useRef<number>(0)

  const refreshCSRFToken = useCallback(async () => {
    const token = await requestCSRFToken()
    formStartTime.current = Date.now()
    setFormData((prev) => ({ ...prev, csrfToken: token }))
  }, [])

  useEffect(() => {
    let active = true
    requestCSRFToken()
      .then((token) => {
        if (active) {
          formStartTime.current = Date.now()
          setFormData((prev) => ({ ...prev, csrfToken: token }))
        }
      })
      .catch((error: unknown) => {
        console.error(
          'Failed to generate CSRF token:',
          error instanceof Error ? error.message : 'Unknown error',
        )
      })
    return () => {
      active = false
    }
  }, [])

  const validateForm = (): boolean => {
    const validation = validateContactSubmission(formData)
    const newErrors: FormErrors = { ...validation.errors }

    if (!formData.csrfToken) {
      newErrors.csrfToken = 'Security token is required'
    }

    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!validateForm()) {
      return
    }

    // Check submission timing
    const elapsed = Date.now() - formStartTime.current
    if (elapsed < SECURITY_CONFIG.submission.minTimeMs) {
      setSubmitStatus('error')
      setSubmitMessage('Please take your time filling out the form.')
      return
    }

    setIsSubmitting(true)
    setSubmitStatus('idle')

    try {
      // Prepare submission data
      const submissionData = {
        name: sanitizeContactInput(formData.name),
        email: sanitizeContactInput(formData.email),
        subject: sanitizeContactInput(formData.subject),
        message: sanitizeContactInput(formData.message),
        honeypot: formData.honeypot,
        csrfToken: formData.csrfToken,
      }

      // Submit to the API route
      const response = await fetch('/api/submit-contact', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(submissionData),
      })

      const result = await response.json()

      if (!response.ok) {
        if (response.status === 403 || response.status >= 500) {
          try {
            await refreshCSRFToken()
          } catch (tokenError) {
            console.error(
              'Failed to refresh CSRF token:',
              tokenError instanceof Error ? tokenError.message : 'Unknown error',
            )
          }
        }
        throw new Error(result.message || result.error || 'Failed to submit form')
      }

      setSubmitStatus('success')
      setSubmitMessage(
        "Thank you for your message! We'll get back to you soon.",
      )
      setFormData((prev) => ({
        ...prev,
        name: '',
        email: '',
        subject: '',
        message: '',
        honeypot: '',
        csrfToken: '',
      }))
      try {
        await refreshCSRFToken()
      } catch (tokenError) {
        console.error(
          'Failed to refresh CSRF token:',
          tokenError instanceof Error ? tokenError.message : 'Unknown error',
        )
      }
    } catch (error) {
      console.error(
        'Contact form submission failed:',
        error instanceof Error ? error.message : 'Unknown error',
      )
      setSubmitStatus('error')
      setSubmitMessage(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again later.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) => {
    const { name, value } = e.target
    setFormData((prev) => ({ ...prev, [name]: value }))

    // Clear error when user starts typing
    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }))
    }
  }

  return (
    <div className="w-full">
      <form onSubmit={handleSubmit} className="form-container">
        <div className="form-grid">
          <div>
            <label htmlFor="name" className="form-label">
              Name <span className="form-required">*</span>
            </label>
            <input
              type="text"
              id="name"
              name="name"
              value={formData.name}
              onChange={handleChange}
              className={errors.name ? 'form-input-error-state' : 'form-input'}
              placeholder="Your name"
              maxLength={SECURITY_CONFIG.fields.name.max}
              autoComplete="name"
            />
            {errors.name && <p className="form-error-message">{errors.name}</p>}
          </div>

          <div>
            <label htmlFor="email" className="form-label">
              Email <span className="form-required">*</span>
            </label>
            <input
              type="email"
              id="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              className={errors.email ? 'form-input-error-state' : 'form-input'}
              placeholder="your.email@example.com"
              maxLength={SECURITY_CONFIG.fields.email.max}
              autoComplete="email"
            />
            {errors.email && (
              <p className="form-error-message">{errors.email}</p>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="subject" className="form-label">
            Subject <span className="form-required">*</span>
          </label>
          <input
            type="text"
            id="subject"
            name="subject"
            value={formData.subject}
            onChange={handleChange}
            className={errors.subject ? 'form-input-error-state' : 'form-input'}
            placeholder="What's this about?"
            maxLength={SECURITY_CONFIG.fields.subject.max}
            autoComplete="off"
          />
          {errors.subject && (
            <p className="form-error-message">{errors.subject}</p>
          )}
        </div>

        <div>
          <label htmlFor="message" className="form-label">
            Message <span className="form-required">*</span>
          </label>
          <textarea
            id="message"
            name="message"
            value={formData.message}
            onChange={handleChange}
            rows={6}
            className={errors.message ? 'form-textarea-error' : 'form-textarea'}
            placeholder="Tell me more..."
            maxLength={SECURITY_CONFIG.fields.message.max}
          />
          {errors.message && (
            <p className="form-error-message">{errors.message}</p>
          )}
        </div>

        {/* Honeypot field - hidden from users */}
        <div style={{ display: 'none' }}>
          <label htmlFor="honeypot" className="form-label">
            Leave this empty
          </label>
          <input
            type="text"
            id="honeypot"
            name="honeypot"
            value={formData.honeypot}
            onChange={handleChange}
            tabIndex={-1}
            autoComplete="off"
          />
        </div>

        {/* Hidden CSRF token */}
        <input type="hidden" name="csrfToken" value={formData.csrfToken} />

        {submitStatus === 'success' && (
          <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-green-800">{submitMessage}</p>
          </div>
        )}

        {submitStatus === 'error' && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-800">{submitMessage}</p>
          </div>
        )}

        <Button
          type="submit"
          variant="gradient"
          size="lg"
          disabled={isSubmitting || !formData.csrfToken}
          loading={isSubmitting}
          className="w-full"
          margin="my-8"
        >
          {isSubmitting ? 'Sending...' : 'Send Message'}
        </Button>
      </form>
    </div>
  )
}
