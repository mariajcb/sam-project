import assert from 'node:assert/strict'
import test from 'node:test'

import {
  calculateSpamScore,
  validateContactSubmission,
} from '../../lib/contact-validation'

const validSubmission = {
  name: 'Taylor Example',
  email: 'taylor@example.com',
  subject: 'A question',
  message: 'This message is long enough to pass validation.',
}

test('accepts and sanitizes a valid contact submission', () => {
  const result = validateContactSubmission({
    ...validSubmission,
    name: '  Taylor Example  ',
    honeypot: '',
  })

  assert.equal(result.isValid, true)
  assert.equal(result.sanitizedData?.name, 'Taylor Example')
})

test('rejects invalid fields and blocked email domains on the server contract', () => {
  const result = validateContactSubmission({
    ...validSubmission,
    name: 'x'.repeat(101),
    email: 'visitor@mailinator.com',
  })

  assert.equal(result.isValid, false)
  assert.ok(result.errors.name)
  assert.ok(result.errors.email)
})

test('assigns spam scores using the shared contact rules', () => {
  const score = calculateSpamScore({
    ...validSubmission,
    subject: 'Casino $$ make money',
    message: 'Click here to buy now: https://example.com',
  })

  assert.ok(score >= 50)
})
