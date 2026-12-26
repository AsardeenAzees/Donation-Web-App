import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Search,
  ChevronDown,
  MapPin,
  Heart,
  BookOpen,
  Stethoscope,
  Leaf,
  ShoppingBasket,
  UsersRound,
  PawPrint,
  LayoutGrid,
  Package,
  HandHelping,
  Clock3,
  ShieldCheck,
  SlidersHorizontal,
  CheckCircle2,
  Copy,
  Building2,
  CalendarDays,
  Box,
  HeartHandshake,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAccount, useData, demo } from './api'
import { t } from './i18n'
import { Action, CaseButton, Check, Field, Pager, Popup, PrivateImage, State, Verified, toast } from './ui'
import { kinds, type Need, type Org } from './model'
const icons: Record<string, typeof Leaf> = {
  Education: BookOpen,
  Healthcare: Stethoscope,
  Environment: Leaf,
  'Food & essentials': ShoppingBasket,
  Community: UsersRound,
  'Animal welfare': PawPrint,
  'All needs': LayoutGrid,
}
const labels = [
  'All needs',
  'Education',
  'Healthcare',
  'Community',
  'Environment',
  'Food & essentials',
  'Animal welfare',
]
function SearchBar() {
  const { locations } = useAccount(),
    nav = useNavigate(),
    [params] = useSearchParams()
  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    const p = new URLSearchParams(params)
    for (const [key, value] of fd)
      if (value) p.set(key, String(value))
      else p.delete(key)
    p.delete('page')
    nav('/needs?' + p.toString())
  }
  return (
    <form key={params.toString()} className="search" role="search" onSubmit={search}>
      <label>
        <Search size={22} />
        <input
          name="q"
          type="search"
          maxLength={100}
          aria-label={t('Search needs, keywords…')}
          defaultValue={params.get('q') || ''}
          placeholder={t('Search needs, keywords…')}
        />
      </label>
      <label className="district">
        <MapPin size={18} />
        <select name="district" aria-label={t('All districts')} defaultValue={params.get('district') || ''}>
          <option value="">{t('All districts')}</option>
          {locations.map((l) => (
            <option key={l.district}>{l.district}</option>
          ))}
        </select>
        <ChevronDown size={16} />
      </label>
      <button className="btn">{t('Search')}</button>
    </form>
  )
}
function Categories({ value, set }: { value: string; set: (s: string) => void }) {
  const { categories } = useAccount()
  return (
    <div className="categories">
      {[...labels, ...categories.filter((c) => !labels.includes(c))]
        .filter((c) => c === 'All needs' || categories.includes(c))
        .map((label) => {
          const Icon = icons[label] || Box,
            category = label === 'All needs' ? '' : label
          return (
            <button type="button" key={label} aria-pressed={value === category} onClick={() => set(category)}>
              <Icon size={19} />
              {t(label)}
            </button>
          )
        })}
    </div>
  )
}
function Picture({ need: n }: { need: Need }) {
  const img = n.media.find((m) => m.purpose === 'photo'),
    Icon = icons[n.category] || HeartHandshake
  return (
    <div className="picture">
      {demo && n.demo_image ? (
        <img loading="lazy" src={'/scripts/fixtures/scene' + n.demo_image + '.webp'} alt="" />
      ) : img ? (
        <PrivateImage id={img.id} />
      ) : (
        <Icon size={68} />
      )}
    </div>
  )
}
function Save({ need: n }: { need: Need }) {
  const me = useAccount(),
    label = t(n.saved ? 'Remove from saved' : 'Save request'),
    icon = <Heart size={19} fill={n.saved ? 'currentColor' : 'none'} />
  return (
    <div className="save">
      {me.profile ? (
        <Action
          op="save"
          style={'icon ' + (n.saved ? 'liked' : '')}
          label={label}
          data={{ id: n.id, saved: !n.saved }}
        >
          {icon}
        </Action>
      ) : (
        <Link className="icon" to="/login" aria-label={label}>
          {icon}
        </Link>
      )}
    </div>
  )
}
export function Card({ need: n }: { need: Need }) {
  const first = n.items[0]
  return (
    <article className="card">
      <div className="relative">
        <Picture need={n} />
        <Verified />
        <Save need={n} />
      </div>
      <div className="cardBody">
        <div className="between small">
          <span className="tag">{t(n.category)}</span>
          <span className="row tight">
            <MapPin size={15} />
            {n.district}
          </span>
        </div>
        <h3>
          <Link to={'/needs/' + n.id}>{n.title}</Link>
        </h3>
        <p className="row tight small">
          <Building2 size={16} />
          {n.requester}
        </p>
        <progress max={100} value={n.progress} aria-label={t('Confirmed progress')} />
        <div className="between small">
          <span>
            {n.items.length === 1 ? (
              <>
                <strong>{first.confirmed}</strong> / {first.target} {first.unit}
              </>
            ) : (
              n.items.length + ' ' + t('items')
            )}
          </span>
          <strong>
            {n.progress}% {t('fulfilled')}
          </strong>
        </div>
        <div className="between small bottom">
          <span className="row tight">
            <Clock3 size={15} />
            {n.status === 'completed' ? t('Completed') : n.deadline}
          </span>
          <Link to={'/needs/' + n.id} className="link row tight">
            {t('View need')}
            <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </article>
  )
}
function Results({ rows }: { rows: Need[] }) {
  return rows.length ? (
    <div className="cards">
      {rows.map((n) => (
        <Card key={n.id} need={n} />
      ))}
    </div>
  ) : (
    <div className="notice">{t('No verified needs match this search.')}</div>
  )
}
export function Steps() {
  return (
    <div className="cards">
      {[
        [Search, 'Find a verified need', 'Browse by district, category or the kind of help you can offer.'],
        [
          HandHelping,
          'Make a pledge',
          'Choose an item and quantity. Wait for acceptance before arranging delivery.',
        ],
        [
          CheckCircle2,
          'Follow the impact',
          'Track delivery and confirmation in your dashboard. Only confirmed help counts.',
        ],
      ].map(([Icon, title, body]) => {
        const Symbol = Icon as typeof Search
        return (
          <article key={String(title)} className="panel stack">
            <Symbol className="accent" />
            <h3>{t(String(title))}</h3>
            <p>{t(String(body))}</p>
          </article>
        )
      })}
    </div>
  )
}
export function Home() {
  useTranslation()
  const [category, set] = useState(''),
    q = useData<Need[]>('needs', { category })
  return (
    <>
      <section className="hero">
        <div className="art">
          <picture>
            <source media="(max-width:760px)" srcSet="/hero-small.webp" />
            <img src="/hero.webp" fetchPriority="high" alt="" />
          </picture>
        </div>
        <div className="wrap">
          <div className="copy">
            <div className="eyebrow">
              <span />
              {t('Community support in Sri Lanka')}
            </div>
            <h1>
              {t('Give where it')}
              <br />
              <em>{t('matters most.')}</em>
            </h1>
            <p>
              {t(
                'Connect with verified needs across Sri Lanka. Give goods, share your skills, or volunteer your time.',
              )}
            </p>
            <SearchBar />
          </div>
        </div>
      </section>
      <section className="wrap needs">
        <Categories value={category} set={set} />
        <div className="between title">
          <h2>{t('Verified needs')}</h2>
          <Link
            to={'/needs' + (category ? '?category=' + encodeURIComponent(category) : '')}
            className="link row"
          >
            {t('View all needs')}
            <ArrowRight size={19} />
          </Link>
        </div>
        <State loading={q.isPending} error={q.error} retry={q.refetch}>
          {q.data && <Results rows={q.data.slice(0, 3)} />}
        </State>
        {demo && <p className="small demo">{t('Fictional demonstration · No real donations')}</p>}
      </section>
      <section className="wrap section">
        <h2>{t('How it works')}</h2>
        <Steps />
      </section>
      <section className="soft">
        <div className="wrap section">
          <h2>{t('Ways to contribute')}</h2>
          <div className="row methods">
            {[Package, HandHelping, UsersRound].map((Icon, i) => (
              <Link className="outline" key={i} to={'/needs?kind=' + kinds[i]}>
                <Icon />
                {t(kinds[i])}
                <ArrowUpRight />
              </Link>
            ))}
          </div>
          <p className="row">
            <ShieldCheck />
            {t(
              'Each requester and need is reviewed separately. Verification reduces risk but cannot guarantee legitimacy.',
            )}{' '}
            <Link className="link" to="/trust">
              {t('Trust and safety')}
            </Link>
          </p>
        </div>
      </section>
    </>
  )
}
function Detail({ id }: { id: string }) {
  const q = useData<Need[]>('needs', { id }),
    n = q.data?.[0],
    me = useAccount()
  return (
    <State loading={q.isPending} error={q.error}>
      {n ? (
        <div className="detail">
          <div className="stack">
            <div className="relative">
              <Picture need={n} />
              <Save need={n} />
            </div>
            <div className="row">
              <Verified />
              <span className="tag">{t(n.category)}</span>
              <small>
                #{n.ref} · {t(n.status)} · {n.priority}
              </small>
            </div>
            <h1>{n.title}</h1>
            <div className="row small">
              <MapPin size={18} />
              {n.location}, {n.district}
              <CalendarDays size={18} />
              {n.deadline}
            </div>
            {n.org ? (
              <Link className="link" to={'/organizations/' + n.org}>
                {n.requester}
              </Link>
            ) : (
              <strong>{n.requester}</strong>
            )}
            <p>{n.description}</p>
            <h3>{t("Why it's needed")}</h3>
            <p>{n.justification}</p>
            <h3>{t('Arrangements')}</h3>
            <p>{n.arrangements}</p>
            {n.media.slice(1).map((m) => (
              <PrivateImage id={m.id} key={m.id} />
            ))}
            {n.updates.map((m) => (
              <div className="panel" key={m.id}>
                <strong>{m.created.slice(0, 10)}</strong>
                <p>{m.body}</p>
              </div>
            ))}
            <div className="row">
              <button
                className="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(location.href)
                    toast(t('Link copied'))
                  } catch {
                    toast(t('Copy the address from your browser'))
                  }
                }}
              >
                <Copy size={16} />
                {t('Share')}
              </button>
              <CaseButton kind="report" id={id} />
            </div>
          </div>
          <aside className="stack">
            <h2>{t('Help needed')}</h2>
            {n.items.map((i) => (
              <article className="panel stack" key={i.id}>
                <span className="tag">{t(i.kind)}</span>
                <h3>{i.label}</h3>
                <progress value={i.confirmed} max={i.target} aria-label={i.label} />
                <strong>
                  {i.confirmed} / {i.target} {i.unit} {t('confirmed')}
                </strong>
                <p className="small">
                  {i.pledged} {t('pledged')} · {i.reserved} {t('reserved')} · {i.remaining} {t('available')}
                </p>
                {i.remaining > 0 &&
                  me.settings.offers &&
                  ['published', 'in_progress'].includes(n.status) &&
                  (me.profile ? (
                    <Popup
                      button="btn"
                      op="pledge"
                      label="Offer help"
                      data={{ item: i.id }}
                      collect={(fd) => ({
                        qty: fd.get('qty'),
                        anonymous: fd.has('anonymous'),
                        message: fd.get('message'),
                      })}
                    >
                      <Field
                        name="qty"
                        label={'Quantity · ' + i.unit}
                        type="number"
                        min={1}
                        max={i.remaining}
                        value={1}
                      />
                      <Field
                        name="message"
                        label="Message to requester"
                        type="area"
                        optional
                        max={400}
                        hint="Arrange a public handover. Do not include sensitive information."
                      />
                      <Check name="anonymous" checked label="Keep my name private from the public" />
                      <small>
                        {t(
                          'Requesters and authorized staff can see your display name. This is a pledge only.',
                        )}
                      </small>
                    </Popup>
                  ) : (
                    <Link className="btn" to="/login">
                      {t('Sign in to help')}
                    </Link>
                  ))}
              </article>
            ))}
            <p className="small">
              {t(
                'Verification reduces risk but cannot guarantee legitimacy. Never send funds based on a message.',
              )}
            </p>
          </aside>
        </div>
      ) : (
        !q.isPending && <p>{t('This need is unavailable.')}</p>
      )}
    </State>
  )
}
function Directory({ org }: { org?: string }) {
  const q = useData<Org[]>('organizations', { id: org })
  return (
    <State loading={q.isPending} error={q.error} empty={!q.data?.length}>
      {org ? (
        <>
          <h1>{q.data?.[0]?.name}</h1>
          <p>
            {q.data?.[0]?.kind} · {t('Verified organization')}
          </p>
          <Listing org={org} />
        </>
      ) : (
        <>
          <h1>{t('Organizations')}</h1>
          <OrgPages />
        </>
      )}
    </State>
  )
}
function OrgPages() {
  const [page, set] = useState(0),
    q = useData<Org[]>('organizations', { page })
  return (
    <State loading={q.isPending} error={q.error}>
      <div className="cards">
        {q.data?.slice(0, 12).map((o) => (
          <Link className="panel stack" key={o.id} to={'/organizations/' + o.id}>
            <Verified />
            <h3>{o.name}</h3>
            <span>{t(o.kind)} →</span>
          </Link>
        ))}
      </div>
      <Pager page={page} set={set} count={q.data?.length || 0} />
    </State>
  )
}
function Listing({ org }: { org?: string }) {
  const [params, set] = useSearchParams(),
    me = useAccount(),
    page = Math.max(0, Number(params.get('page')) || 0)
  const filter = Object.fromEntries(
    [...params].filter(([k]) =>
      [
        'q',
        'category',
        'district',
        'kind',
        'priority',
        'status',
        'province',
        'progress',
        'sort',
        'since',
      ].includes(k),
    ),
  )
  const q = useData<Need[]>('needs', { ...filter, page, org })
  const update = (v: Record<string, string>) =>
    set(Object.fromEntries(Object.entries({ ...filter, ...v }).filter((entry) => entry[1])))
  return (
    <>
      {!org && (
        <>
          <h1>{t('Explore needs')}</h1>
          <SearchBar />
          <Categories value={filter.category || ''} set={(c) => update({ category: c })} />
        </>
      )}
      <details className="panel filters">
        <summary>
          <SlidersHorizontal size={17} />
          {t('Filters')}
        </summary>
        <form
          className="formgrid"
          key={params.toString()}
          onSubmit={(e) => {
            e.preventDefault()
            update(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
          }}
        >
          {Object.entries({
            province: [...new Set(me.locations.map((l) => l.province))],
            kind: kinds.slice(0, me.settings.money ? 4 : 3),
            priority: ['Standard', 'Urgent'],
            status: ['all', 'published', 'in_progress', 'fulfilled', 'completed'],
            progress: ['25', '50', '75', '100'],
            sort: ['Deadline', 'Progress'],
          }).map(([k, v]) => (
            <Field
              key={k}
              label={k === 'progress' ? 'Minimum progress %' : k}
              name={k}
              optional
              value={filter[k]}
              options={[['', k === 'status' ? 'Open' : k === 'sort' ? 'Latest' : 'Any'], ...v]}
            />
          ))}
          <Field name="since" label="Since" type="date" optional value={filter.since} />
          <button className="btn">{t('Apply filters')}</button>
          <button type="button" className="outline" onClick={() => set({})}>
            {t('Clear')}
          </button>
        </form>
      </details>
      <State error={q.error} loading={q.isPending}>
        {q.data && <Results rows={q.data.slice(0, 12)} />}
      </State>
      <Pager page={page} set={(p) => update({ page: String(p) })} count={q.data?.length || 0} />
    </>
  )
}
export function Discovery() {
  useTranslation()
  const { id, org } = useParams(),
    loc = useLocation()
  return (
    <section className="wrap section">
      {id ? (
        <Detail id={id} />
      ) : loc.pathname.startsWith('/organizations') ? (
        <Directory org={org} />
      ) : (
        <Listing />
      )}
    </section>
  )
}
