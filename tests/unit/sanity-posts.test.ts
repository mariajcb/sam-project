import assert from 'node:assert/strict'
import test, { before } from 'node:test'

import type { SanityClient } from 'next-sanity'

process.env.NEXT_PUBLIC_SANITY_PROJECT_ID ||= 'test-project'
process.env.NEXT_PUBLIC_SANITY_DATASET ||= 'production'

let getPostBySlug: typeof import('../../lib/sanity.client').getPostBySlug
let getPostAndMoreStories: typeof import('../../lib/sanity.client').getPostAndMoreStories

before(async () => {
  const clientModule = await import('../../lib/sanity.client')
  getPostBySlug = clientModule.getPostBySlug
  getPostAndMoreStories = clientModule.getPostAndMoreStories
})

function fakeClient(result: unknown): SanityClient {
  return {
    fetch: async () => result,
  } as unknown as SanityClient
}

test('returns null for an unknown or deleted post', async () => {
  assert.equal(await getPostBySlug(fakeClient(null), 'missing'), null)
  assert.equal(await getPostAndMoreStories(fakeClient(null), 'deleted'), null)
  assert.equal(
    await getPostAndMoreStories(
      fakeClient({ post: null, morePosts: [] }),
      'deleted',
    ),
    null,
  )
})

test('preserves a valid post and falls back to an empty stories list', async () => {
  const post = { _id: 'post-1', title: 'A real post', slug: 'real-post' }
  const result = await getPostAndMoreStories(
    fakeClient({ post, morePosts: undefined }),
    'real-post',
  )

  assert.deepEqual(result, { post, morePosts: [] })
})
