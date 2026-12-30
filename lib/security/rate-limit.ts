import { SECURITY_CONFIG } from './config'

const requests = new Map<string, number[]>()
let lastCleanup = Date.now()

export function isRateLimited(
  identifier: string,
  now: number = Date.now(),
): boolean {
  if (now - lastCleanup >= SECURITY_CONFIG.rateLimit.windowMs) {
    for (const [key, timestamps] of requests) {
      if (
        timestamps.every(
          (timestamp) => now - timestamp >= SECURITY_CONFIG.rateLimit.windowMs,
        )
      ) {
        requests.delete(key)
      }
    }
    lastCleanup = now
  }

  const recentRequests = (requests.get(identifier) || []).filter(
    (timestamp) => now - timestamp < SECURITY_CONFIG.rateLimit.windowMs,
  )

  if (recentRequests.length >= SECURITY_CONFIG.rateLimit.requests) {
    requests.set(identifier, recentRequests)
    return true
  }

  recentRequests.push(now)
  requests.set(identifier, recentRequests)
  return false
}
