import type { ReactNode } from 'react'

export default function PostTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="mb-12 text-center text-6xl font-bold leading-tight tracking-tighter md:text-left md:text-7xl md:leading-none lg:text-8xl text-balance">
      {children}
    </h1>
  )
}
