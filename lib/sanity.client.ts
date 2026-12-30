import type { SanityDocument, SanityDocumentStub } from '@sanity/client'
import {
  apiVersion,
  dataset,
  getWriteToken,
  projectId,
  studioUrl,
  useCdn,
  validateSanityEnvironment,
} from 'lib/sanity.api'
import {
  indexQuery,
  type Post,
  postAndMoreStoriesQuery,
  postBySlugQuery,
  postSlugsQuery,
  type Settings,
  settingsQuery,
} from 'lib/sanity.queries'
import {
  createClient,
  type SanityClient,
} from 'next-sanity'

import { handleSecurityError } from './security'

export const client = createClient({
  projectId,
  dataset,
  apiVersion,
  useCdn,
  perspective: 'published',
})

export function getClient(preview?: { token: string }): SanityClient {
  const client = createClient({
    projectId,
    dataset,
    apiVersion,
    useCdn,
    perspective: 'published',
    token: preview?.token,
  })
  return client
}

/**
 * Get a Sanity client with write permissions for creating documents
 * This should only be used on the server side for security
 */
export function getWriteClient(): SanityClient {
  try {
    // Only validate on server side
    if (typeof window === 'undefined') {
      validateSanityEnvironment()
    }
    
    // Get and validate write token
    const writeToken = getWriteToken()
    
    // Create secure client with write permissions
    const client = createClient({
      projectId,
      dataset,
      apiVersion,
      useCdn: false, // Always use fresh data for write operations
      perspective: 'published',
      token: writeToken,
    })
    
    return client
  } catch (error: unknown) {
    console.error('Failed to create write client:', error)
    const errorMessage = error instanceof Error ? error.message : ''
    
    // Provide more helpful error messages for environment issues
    if (errorMessage.includes('Missing required environment variable')) {
      throw new Error('Environment configuration error. Please check your .env.local file and restart the development server.')
    }
    
    const securityError = handleSecurityError(error, 'getWriteClient')
    throw new Error(securityError.message)
  }
}

/**
 * Secure document creation with validation and error handling
 * This is a wrapper around the write client for additional security
 */
export class SanityDocumentConflictError extends Error {
  constructor() {
    super('Document already exists')
    this.name = 'SanityDocumentConflictError'
  }
}

function isSanityConflict(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error &&
    error.statusCode === 409
  )
}

export async function createCSRFTokenUse(submissionId: string): Promise<boolean> {
  const hash = submissionId.startsWith('contact-')
    ? submissionId.slice('contact-'.length)
    : ''
  if (!/^[a-f0-9]{64}$/.test(hash)) {
    throw new Error('Invalid CSRF submission identifier')
  }

  try {
    await getWriteClient().create({
      _id: `csrf-${hash}`,
      _type: 'csrfTokenUse',
    })
    return true
  } catch (error) {
    if (isSanityConflict(error)) return false

    const securityError = handleSecurityError(error, 'createCSRFTokenUse')
    throw new Error(securityError.message)
  }
}

export async function createSecureDocument(
  document: Record<string, unknown> & { _id?: string },
  documentType: string,
): Promise<SanityDocument> {
  try {
    const writeClient = getWriteClient()
    
    // Add security metadata
    const secureDocument = {
      ...document,
      _type: documentType,
      _createdAt: new Date().toISOString(),
      _updatedAt: new Date().toISOString(),
      // Add security tracking
      _security: {
        createdVia: 'contact-form',
        timestamp: new Date().toISOString(),
        version: '1.0',
      }
    }
    
    const result = await writeClient.create({
      ...secureDocument,
      _type: documentType,
    } as SanityDocumentStub)
    
    // Log successful creation (without sensitive data)
    console.log(`Successfully created ${documentType} document:`, { 
      id: result._id, 
      type: documentType,
      timestamp: new Date().toISOString()
    })
    
    return result
  } catch (error) {
    if (isSanityConflict(error)) {
      throw new SanityDocumentConflictError()
    }

    const securityError = handleSecurityError(error, 'createSecureDocument')
    throw new Error(securityError.message)
  }
}

export const getSanityImageConfig = () => getClient()

export async function getSettings(client: SanityClient): Promise<Settings> {
  return (await client.fetch(settingsQuery)) || {}
}

export async function getAllPosts(client: SanityClient): Promise<Post[]> {
  return (await client.fetch(indexQuery)) || []
}

export async function getAllPostsSlugs(): Promise<Pick<Post, 'slug'>[]> {
  const client = getClient()
  const slugs = (await client.fetch<string[]>(postSlugsQuery)) || []
  return slugs.map((slug) => ({ slug }))
}

export async function getPostBySlug(
  client: SanityClient,
  slug: string,
): Promise<Post | null> {
  return (await client.fetch<Post | null>(postBySlugQuery, { slug })) ?? null
}

export async function getPostAndMoreStories(
  client: SanityClient,
  slug: string,
): Promise<{ post: Post; morePosts: Post[] } | null> {
  const result = await client.fetch<{
    post: Post | null
    morePosts: Post[]
  } | null>(postAndMoreStoriesQuery, { slug })

  if (!result?.post) return null

  return {
    post: result.post,
    morePosts: result.morePosts || [],
  }
}
