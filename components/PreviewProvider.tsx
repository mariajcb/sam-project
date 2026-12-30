import { createClient } from '@sanity/client'
import { LiveQueryProvider } from '@sanity/preview-kit'
import { apiVersion, dataset, projectId, useCdn } from 'lib/sanity.api'
import { useMemo } from 'react'

export default function PreviewProvider({
  children,
  token,
}: {
  children: React.ReactNode
  token: string
}) {
  const client = useMemo(
    () =>
      createClient({
        projectId,
        dataset,
        apiVersion,
        useCdn,
        perspective: 'published',
        token,
      }),
    [token],
  )
  return <LiveQueryProvider client={client}>{children}</LiveQueryProvider>
}
