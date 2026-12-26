import { StrictMode, Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { QueryClientProvider, useQuery } from '@tanstack/react-query'
import { ChevronDown, Globe2, Menu, Plus, UserRound } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import '@fontsource-variable/dm-sans/wght.css'
import '@fontsource/instrument-serif/latin-400-italic.css'
import './style.css'
import { Account, brand, cache, demo, read, supa, useAccount } from './api'
import { language, languages, t } from './i18n'
import { Notices, State } from './ui'
import type { Context } from './model'
import { Home, Discovery } from './Discovery'
const Dashboard = lazy(() => import('./Dashboard'))
const Auth = lazy(() => import('./Auth'))
const Info = lazy(() => import('./Info'))
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch() {
    console.error({ code: 'UI_RENDER', trace: crypto.randomUUID() })
  }
  render() {
    return this.state.failed ? (
      <main className="wrap section">
        <h1>{t('Something went wrong')}</h1>
        <button className="btn" onClick={() => location.assign('/')}>
          {t('Home')}
        </button>
      </main>
    ) : (
      this.props.children
    )
  }
}
function Logo() {
  return (
    <Link to="/" className="logo">
      <img src="/heart.svg" alt="" />
      {brand}
    </Link>
  )
}
function Header() {
  const { i18n } = useTranslation(),
    me = useAccount(),
    [open, set] = useState(false)
  const loc = useLocation()
  useEffect(() => {
    set(false)
    window.scrollTo(0, 0)
    document.title = brand + ' · ' + t('Community support in Sri Lanka')
  }, [loc.pathname, loc.search, i18n.language])
  return (
    <header>
      <div className="wrap head">
        <Logo />
        <nav className={open ? 'primary open' : 'primary'} aria-label={t('Main')}>
          <NavLink to="/needs">{t('Explore needs')}</NavLink>
          <NavLink to="/organizations">{t('Organizations')}</NavLink>
          <NavLink to="/how">{t('How it works')}</NavLink>
          <Link className="sm:hidden" to="/dashboard/mine">
            {t('Post a need')}
          </Link>
        </nav>
        <div className="tools">
          <label className="lang">
            <Globe2 size={18} />
            <span>{i18n.language.toUpperCase()}</span>
            <ChevronDown size={14} />
            <select aria-label="Language" value={i18n.language} onChange={(e) => language(e.target.value)}>
              {Object.entries(languages).map(([k, v]) => (
                <option value={k} key={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <Link
            className="login"
            aria-label={t(me.userId ? 'Dashboard' : 'Sign in')}
            to={me.userId ? '/dashboard' : '/login'}
          >
            <UserRound size={20} />
            <span>{t(me.userId ? 'Dashboard' : 'Sign in')}</span>
            {me.unread > 0 && <b>{me.unread}</b>}
          </Link>
          <Link className="btn post" to="/dashboard/mine">
            <Plus size={19} />
            {t('Post a need')}
          </Link>
          <button
            className="mobile icon"
            aria-label={t('Menu')}
            aria-expanded={open}
            onClick={() => set(!open)}
          >
            <Menu />
          </button>
        </div>
      </div>
    </header>
  )
}
function Footer() {
  return (
    <footer>
      <div className="wrap">
        <div className="between">
          <Logo />
          <div className="row">
            {Object.entries({
              about: 'About',
              trust: 'Trust and safety',
              contact: 'Contact',
              help: 'Help',
              terms: 'Terms',
              privacy: 'Privacy',
            }).map(([path, title]) => (
              <Link key={path} to={'/' + path}>
                {t(title)}
              </Link>
            ))}
          </div>
        </div>
        <p>
          {demo
            ? 'Local demonstration · Fictional requests and organizations · No real donations'
            : t('Independent community platform. Verification reduces risk but cannot guarantee legitimacy.')}
        </p>
      </div>
    </footer>
  )
}
// Static shell for the public landing page while the eligibility context loads.
const visitor: Context = {
  userId: null,
  profile: null,
  role: null,
  staff: false,
  admin: false,
  unread: 0,
  settings: { live: false, offers: false, money: false, publications: false, retention_days: 90 },
  categories: [],
  locations: [],
  rules: [],
}
export function App() {
  const path = useLocation().pathname
  const [online, set] = useState(import.meta.env.SSR || navigator.onLine)
  const ctx = useQuery({ queryKey: ['context'], queryFn: () => read<Context>('context') })
  useEffect(() => {
    const status = () => set(navigator.onLine)
    window.addEventListener('online', status)
    window.addEventListener('offline', status)
    const sub = supa?.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') location.replace('/recover')
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN' || event === 'MFA_CHALLENGE_VERIFIED')
        setTimeout(() => {
          cache.removeQueries({ predicate: (q) => q.queryKey[0] !== 'context' })
          void cache.invalidateQueries()
        }, 0)
    })
    return () => {
      sub?.data.subscription.unsubscribe()
      window.removeEventListener('online', status)
      window.removeEventListener('offline', status)
    }
  }, [])
  if (!ctx.data && (path !== '/' || ctx.error))
    return (
      <main className="wrap section">
        <State error={ctx.error} loading={ctx.isPending} />
      </main>
    )
  return (
    <Account.Provider value={ctx.data ?? visitor}>
      <a className="skip" href="#main">
        {t('Skip to content')}
      </a>
      <Header />
      {(!online || ctx.error) && (
        <div className="notice error" role="alert">
          {t('Connection interrupted. Information may be out of date.')}
        </div>
      )}
      <main id="main">
        <Suspense fallback={<div className="skeleton" />}>
          <Routes>
            <Route path="/" element={<Home />} />
            {['needs', 'needs/:id', 'organizations', 'organizations/:org'].map((p) => (
              <Route key={p} path={p} element={<Discovery />} />
            ))}
            <Route path="dashboard/:section?" element={<Dashboard />} />
            {['login', 'recover', 'auth'].map((p) => (
              <Route key={p} path={p} element={<Auth />} />
            ))}
            <Route path="*" element={<Info />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <Notices />
    </Account.Provider>
  )
}
if (!import.meta.env.SSR) {
  const root = document.getElementById('root')!
  const tree = (
    <StrictMode>
      <Boundary>
        <QueryClientProvider client={cache}>
          <BrowserRouter>
            <App />
          </BrowserRouter>
        </QueryClientProvider>
      </Boundary>
    </StrictMode>
  )
  if (
    root.hasChildNodes() &&
    location.pathname === '/' &&
    !location.search &&
    document.documentElement.lang === 'en'
  )
    hydrateRoot(root, tree)
  else createRoot(root).render(tree)
}
