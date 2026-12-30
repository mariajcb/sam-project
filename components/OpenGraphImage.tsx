// Renders the Open Graph image used on the home page

export const width = 1200
export const height = 630

export function OpenGraphImage({ title }: { title: string }) {
  return (
    <div
      style={{
        width,
        height,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#fff',
        color: '#111',
        fontSize: 64,
        fontWeight: 700,
        textAlign: 'center',
      }}
    >
      {title}
    </div>
  )
}
