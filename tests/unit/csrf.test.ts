import assert from 'node:assert/strict'
import test from 'node:test'

import {
  issueCSRFToken,
  SESSION_COOKIE,
  validateCSRFToken,
} from '../../lib/csrf'

process.env.CSRF_SECRET = 'test-secret-with-more-than-thirty-two-characters'

function requestWithCookie(cookieValue: string) {
  return { cookies: { [SESSION_COOKIE]: cookieValue } }
}

test('accepts a signed token for its matching session when unused', async () => {
  const issued = issueCSRFToken()
  const result = await validateCSRFToken(
    requestWithCookie(issued.cookieValue),
    issued.token,
    async () => false,
  )

  assert.equal(result.isValid, true)
  assert.match(result.submissionId || '', /^contact-[a-f0-9]{64}$/)
})

test('rejects missing and cross-session tokens', async () => {
  const first = issueCSRFToken()
  const second = issueCSRFToken()

  const missing = await validateCSRFToken(
    requestWithCookie(first.cookieValue),
    undefined,
    async () => false,
  )
  const crossSession = await validateCSRFToken(
    requestWithCookie(first.cookieValue),
    second.token,
    async () => false,
  )

  assert.equal(missing.isValid, false)
  assert.equal(crossSession.isValid, false)
})

test('rejects expired tokens', async () => {
  const issued = issueCSRFToken()
  const originalNow = Date.now
  Date.now = () => originalNow() + issued.maxAgeSeconds * 1000 + 1
  try {
    const result = await validateCSRFToken(
      requestWithCookie(issued.cookieValue),
      issued.token,
      async () => false,
    )
    assert.equal(result.isValid, false)
    assert.equal(result.error, 'Expired CSRF token')
  } finally {
    Date.now = originalNow
  }
})

test('rejects tokens whose nonce has already created a submission', async () => {
  const issued = issueCSRFToken()
  const result = await validateCSRFToken(
    requestWithCookie(issued.cookieValue),
    issued.token,
    async () => true,
  )

  assert.equal(result.isValid, false)
  assert.equal(result.error, 'CSRF token already used')
})
