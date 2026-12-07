import {
  SignIn,
  SignUp,
  Show,
  SignInButton,
  SignUpButton,
  UserButton,
  OrganizationSwitcher,
  OrganizationProfile,
  OrganizationList,
  CreateOrganization,
  useAuth,
  useUser,
  useOrganization,
} from '@clerk/react'

// ── Portal selection ─────────────────────────────────────────────────────────
function detectPortal(): 'admin' | 'customer' {
  const hostname = window.location.hostname
  if (hostname.startsWith('admin.')) return 'admin'
  if (hostname === 'localhost' || hostname === '127.0.0.1') {
    return new URLSearchParams(window.location.search).get('portal') === 'admin'
      ? 'admin'
      : 'customer'
  }
  return 'customer'
}

function wantsSignUp(): boolean {
  const p = window.location.search
  const h = window.location.hash
  return p.includes('sign-up') || h.includes('sign-up')
}

// ── Shared layout ────────────────────────────────────────────────────────────
function Shell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main style={{ maxWidth: 960, margin: '0 auto', padding: 32, fontFamily: 'system-ui, sans-serif', color: '#0f172a' }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: 16, marginBottom: 32 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24 }}>FSMarketing</h1>
          <p style={{ margin: 0, color: '#64748b', fontSize: 14 }}>{subtitle}</p>
        </div>
        <Show when="signed-out">
          <div style={{ display: 'flex', gap: 12 }}>
            <SignInButton />
            <SignUpButton />
          </div>
        </Show>
        <Show when="signed-in">
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <OrganizationSwitcher hidePersonal={false} afterSelectOrganizationUrl="/" afterSelectPersonalUrl="/" />
            <UserButton />
          </div>
        </Show>
      </header>
      <h2 style={{ fontSize: 22, marginTop: 0 }}>{title}</h2>
      {children}
    </main>
  )
}

// ── Owner / Admin portal ─────────────────────────────────────────────────────
function AdminGuard() {
  const { isSignedIn } = useAuth()
  const { user } = useUser()
  const { membership } = useOrganization()

  if (!isSignedIn) return null

  const publicMetadata = (user?.publicMetadata ?? {}) as Record<string, unknown>
  const platformRole = typeof publicMetadata.role === 'string' ? publicMetadata.role : ''
  const isPlatformOwner = platformRole === 'owner'
  const isPlatformAdmin = isPlatformOwner || platformRole === 'admin'
  const isOrgAdmin = membership?.role === 'org:admin'
  const canManagePlatform = isPlatformAdmin
  const canManageOrganization = isOrgAdmin || isPlatformAdmin

  if (!canManagePlatform && !canManageOrganization) {
    return (
      <section style={{ padding: 24, background: '#fff7ed', borderRadius: 12, border: '1px solid #fed7aa' }}>
        <h3>Insufficient permissions</h3>
        <p>Owner / administrator access is required. Sign in as an organization admin or a platform owner/admin.</p>
        <p style={{ color: '#64748b', fontSize: 13 }}>Current organization role: {membership?.role ?? 'none'}</p>
      </section>
    )
  }

  return (
    <section style={{ display: 'grid', gap: 24 }}>
      {canManagePlatform ? (
        <article style={{ padding: 20, border: '1px solid #e2e8f0', borderRadius: 12 }}>
          <h3>Platform administration</h3>
          <p style={{ color: '#64748b' }}>
            Platform role: <strong>{isPlatformOwner ? 'owner' : 'admin'}</strong>. Manage organizations, members, RBAC, and enterprise settings.
          </p>
          <ul style={{ lineHeight: 1.8 }}>
            <li>Organizations + membership</li>
            <li>Role-based access control (org:admin / org:member)</li>
            <li>Enterprise organization provisioning + invitations</li>
            <li>Billing &amp; commercialization (enterprise)</li>
          </ul>
        </article>
      ) : null}
      {canManageOrganization ? (
        <article style={{ padding: 20, border: '1px solid #e2e8f0', borderRadius: 12 }}>
          <h3>Organization profile</h3>
          <OrganizationProfile />
        </article>
      ) : null}
    </section>
  )
}

function AdminPortal() {
  const pathname = window.location.pathname
  const showSignUp = wantsSignUp()
  if (pathname.endsWith('/sign-in')) return <SignIn routing="hash" signUpUrl="/sign-up" />
  if (pathname.endsWith('/sign-up')) return <SignUp routing="hash" signInUrl="/sign-in" />

  return (
    <Shell title="Owner / Admin Portal" subtitle="admin.fsmarketing.pro">
      <Show when="signed-out">
        {showSignUp ? <SignUp signInUrl="/sign-in" /> : <SignIn signUpUrl="/sign-up" />}
      </Show>
      <Show when="signed-in">
        <AdminGuard />
      </Show>
    </Shell>
  )
}

// ── Client / Customer portal ─────────────────────────────────────────────────
function CustomerGuard() {
  const { isSignedIn } = useAuth()
  const { membership } = useOrganization()

  if (!isSignedIn) return null

  return (
    <section style={{ display: 'grid', gap: 24 }}>
      <article style={{ padding: 20, border: '1px solid #e2e8f0', borderRadius: 12 }}>
        <h3>Customer dashboard</h3>
        <p style={{ color: '#64748b' }}>Welcome. Manage your FSMarketing workspace, team, and subscription.</p>
        <p style={{ color: '#64748b', fontSize: 13 }}>
          Organization role: <strong>{membership?.role ?? 'personal account'}</strong>
        </p>
      </article>
      <article style={{ padding: 20, border: '1px solid #e2e8f0', borderRadius: 12 }}>
        <h3>Your organization</h3>
        {membership ? <OrganizationProfile /> : <CreateOrganization afterCreateOrganizationUrl="/" />}
      </article>
    </section>
  )
}

function CustomerPortal() {
  const pathname = window.location.pathname
  const showSignUp = wantsSignUp()
  if (pathname.endsWith('/sign-in')) return <SignIn routing="hash" signUpUrl="/sign-up" />
  if (pathname.endsWith('/sign-up')) return <SignUp routing="hash" signInUrl="/sign-in" />

  return (
    <Shell title="Client / Customer Portal" subtitle="fsmarketing.pro">
      <Show when="signed-out">
        {showSignUp ? <SignUp signInUrl="/sign-in" /> : <SignIn signUpUrl="/sign-up" />}
        <p style={{ marginTop: 24, color: '#64748b', fontSize: 14 }}>
          Enterprise customers: sign in to manage your organization, invite teammates, and access FSMarketing.
        </p>
      </Show>
      <Show when="signed-in">
        <CustomerGuard />
      </Show>
    </Shell>
  )
}

// ── App root ─────────────────────────────────────────────────────────────────
export default function App() {
  return detectPortal() === 'admin' ? <AdminPortal /> : <CustomerPortal />
}

// Re-export for completeness
export { AdminPortal, CustomerPortal, OrganizationList }
