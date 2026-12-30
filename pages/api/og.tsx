import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

import { createClient } from '@sanity/client'
import { ImageResponse } from '@vercel/og'
import { height, OpenGraphImage, width } from 'components/OpenGraphImage'
import * as demo from 'lib/demo.data'
import { apiVersion, dataset, projectId } from 'lib/sanity.api'
import { Settings, settingsQuery } from 'lib/sanity.queries'
import type { NextApiRequest, NextApiResponse } from 'next'

export default async function og(req: NextApiRequest, res: NextApiResponse) {
  const font = readFile(join(process.cwd(), 'public/Inter-Bold.woff'))

  let title = Array.isArray(req.query.title)
    ? req.query.title[0]
    : req.query.title
  if (!title) {
    const client = createClient({
      projectId,
      dataset,
      apiVersion,
      useCdn: false,
    })
    const settings = (await client.fetch<Settings>(settingsQuery)) || {}
    title = settings?.ogImage?.title
  }

  const image = new ImageResponse(
    <OpenGraphImage title={title || demo.ogImageTitle} />,
    {
      width,
      height,
      fonts: [
        {
          name: 'Inter',
          data: await font,
          style: 'normal',
          weight: 700,
        },
      ],
    },
  )

  image.headers.forEach((value, key) => res.setHeader(key, value))
  res.status(image.status).send(Buffer.from(await image.arrayBuffer()))
}
