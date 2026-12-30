import { height, width } from 'components/OpenGraphImage'
import React, { lazy, Suspense, useDeferredValue } from 'react'
import { type ObjectInputProps } from 'sanity'

const OpenGraphPreview = lazy(() => import('./OpenGraphPreview'))

const fallback = (
  <div
    style={{
      aspectRatio: `${width} / ${height}`,
      height: '100%',
      width: '100%',
    }}
  />
)

export default function OpenGraphInput(props: ObjectInputProps) {
  const value = useDeferredValue(props.value)
  return (
    <div>
      <Suspense fallback={fallback}>
        {value &&
        typeof value === 'object' &&
        'title' in value &&
        typeof value.title === 'string'
          ? <OpenGraphPreview title={value.title} />
          : fallback}
      </Suspense>
      {props.renderDefault(props)}
    </div>
  )
}
