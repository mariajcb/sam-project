import type { NextApiRequest, NextApiResponse } from 'next'

import { issueCSRFToken, SESSION_COOKIE } from '../../lib/csrf'
import { SECURITY_CONFIG } from '../../lib/security/config'

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse,
) {
  // Only allow GET requests
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const { token, cookieValue, maxAgeSeconds } = issueCSRFToken()
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${cookieValue}; Max-Age=${maxAgeSeconds}; Path=/api; HttpOnly; SameSite=Strict${secure}`,
    )

    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({
      token,
      expiresIn: SECURITY_CONFIG.csrf.tokenTtlMs,
    })
  } catch (error) {
    console.error(
      'CSRF token generation failed:',
      error instanceof Error ? error.message : 'Unknown error',
    )
    res.status(500).json({
      error: 'Failed to generate security token',
    })
  }
}
