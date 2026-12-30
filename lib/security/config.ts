export const SECURITY_CONFIG = {
  fields: {
    name: { min: 2, max: 100 },
    email: { min: 5, max: 254 },
    subject: { min: 3, max: 200 },
    message: { min: 10, max: 5000 },
    userAgent: 500,
    ipAddress: 45,
  },
  submission: {
    minTimeMs: 2000,
    maxTimeMs: 5 * 60 * 1000,
  },
  csrf: {
    cookieName: 'contact-session',
    tokenTtlMs: 5 * 60 * 1000,
    clockSkewMs: 30 * 1000,
  },
  rateLimit: {
    requests: 10,
    windowMs: 60 * 1000,
  },
  email: {
    rateLimitPerHour: 100,
    maxRecipients: 10,
    maxAttachments: 5,
    maxAttachmentSize: 10 * 1024 * 1024,
    allowedMimeTypes: [
      'text/plain',
      'text/html',
      'application/pdf',
      'image/jpeg',
      'image/png',
      'image/gif',
    ],
    blockedDomains: [
      'tempmail.com',
      '10minutemail.com',
      'guerrillamail.com',
      'mailinator.com',
      'throwaway.email',
    ],
  },
}
