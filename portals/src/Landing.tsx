// Edit this text before merging. Keep claims you can stand behind.
const COPY = {
  name: 'FSMarketing',
  tagline: 'Sign in to manage your workspace, team, and subscription.',
  signIn: 'Sign in',
  signUp: 'Create account',
}

const button = {
  display: 'inline-block',
  padding: '10px 20px',
  borderRadius: 8,
  border: '1px solid #0f172a',
  textDecoration: 'none',
  fontSize: 15,
} as const

export default function Landing() {
  return (
    <section style={{ display: 'grid', gap: 20, textAlign: 'center', padding: '40px 0' }}>
      <h3 style={{ fontSize: 32, margin: 0 }}>{COPY.name}</h3>
      <p style={{ color: '#64748b', fontSize: 16, margin: 0 }}>{COPY.tagline}</p>
      <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
        <a href="/sign-in" style={{ ...button, background: '#0f172a', color: '#ffffff' }}>{COPY.signIn}</a>
        <a href="/sign-up" style={{ ...button, background: '#ffffff', color: '#0f172a' }}>{COPY.signUp}</a>
      </div>
    </section>
  )
}
