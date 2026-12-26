import { useState, type ReactNode } from 'react'
import { Navigate, NavLink, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supa, useAccount, useData } from './api'
import { useQuery } from '@tanstack/react-query'
import { t } from './i18n'
import { Action, Check, Field, Pager, Popup, State } from './ui'
import type { Admin, Application, Need, Offer, Ticket } from './model'
import { Create, Apply, ManageNeed, Verification } from './Requests'
import { MFA, Profile, Settings, SignOut } from './Auth'
import { Card } from './Discovery'

type SampleNeed = Pick<Need, 'title' | 'category' | 'district' | 'location' | 'description'> & {
  slot: number
  item: string
  target: number
  method: string
  unit: string
}

function PrivateSamples() {
  const me = useAccount()
  const q = useQuery({
    queryKey: ['private-samples', me.userId],
    queryFn: async () => {
      if (!supa) return []
      const { data, error } = await supa.rpc('sample_needs').abortSignal(AbortSignal.timeout(12000))
      if (error) throw Error('SERVICE')
      return data as SampleNeed[]
    },
  })
  if (!q.error && !q.data?.length) return null
  return (
    <section className="stack">
      <h2>{t('Private samples')}</h2>
      <State error={q.error} retry={q.refetch}>
        <p className="notice">{t('Fictional examples. Only you can see them. Donations are disabled.')}</p>
        <div className="cards">
          {q.data?.map((sample) => (
            <article key={sample.slot} className="panel stack">
              <p className="small">
                {t(sample.category)} · {sample.location}
              </p>
              <h3>{sample.title}</h3>
              <p>{sample.description}</p>
              <strong>
                {sample.item} · {sample.target} {sample.unit}
              </strong>
              <span>{t(sample.method)}</span>
            </article>
          ))}
        </div>
      </State>
    </section>
  )
}
function List<T extends { id: string }>({
  section,
  render,
  grid,
}: {
  section: string
  render: (r: T) => ReactNode
  grid?: boolean
}) {
  const [page, set] = useState(0),
    q = useData<T[]>(section, { page })
  return (
    <State loading={q.isPending} error={q.error} retry={q.refetch}>
      <div className={grid ? 'cards' : 'stack'}>
        {q.data?.slice(0, 12).map((r) => (
          <div key={r.id}>{render(r)}</div>
        ))}
        {!q.data?.length && <p className="notice">{t('Nothing to show here yet.')}</p>}
      </div>
      <Pager page={page} count={q.data?.length || 0} set={set} />
    </State>
  )
}
export function moves(status: string, incoming: boolean) {
  if (status === 'pledged') return incoming ? ['accepted', 'declined'] : ['cancelled']
  if (status === 'delivered') return incoming ? ['confirmed', 'disputed'] : ['disputed']
  if (['accepted', 'scheduled'].includes(status))
    return [
      ...(status === 'accepted' ? ['scheduled'] : []),
      ...(incoming ? [] : ['delivered']),
      'cancelled',
      'disputed',
    ]
  return []
}
const verbs: Record<string, string> = {
  accepted: 'Accept',
  declined: 'Decline',
  scheduled: 'Schedule',
  delivered: 'Mark delivered',
  confirmed: 'Confirm receipt',
  disputed: 'Dispute',
  cancelled: 'Cancel pledge',
}
function Contribution({ c, section }: { c: Offer; section: string }) {
  const dispute = section === 'disputes',
    actions = dispute ? ['confirmed', 'cancelled'] : moves(c.status, section === 'incoming')
  return (
    <article className="panel stack">
      <div className="between">
        <h3>{c.title}</h3>
        <span className="tag">{t(c.status)}</span>
      </div>
      <p>
        {c.label} · {c.qty} {c.unit} · {c.donor_name}
      </p>
      {c.message && <p>{c.message}</p>}
      {c.schedule && <p>{new Date(c.schedule).toLocaleString()}</p>}
      {c.payment && <p className="notice">{c.payment}</p>}
      {c.history && (
        <details>
          <summary>{t('History')}</summary>
          {c.history.map((event) => (
            <p key={event.created}>
              {event.status} · {new Date(event.created).toLocaleString()}
            </p>
          ))}
        </details>
      )}
      <div className="row">
        {actions.map((status) =>
          dispute || ['scheduled', 'disputed'].includes(status) ? (
            <Popup
              key={status}
              label={verbs[status]}
              op="move"
              data={{ id: c.id, status }}
              collect={(f) =>
                status === 'scheduled'
                  ? { schedule: new Date(String(f.get('schedule'))).toISOString() }
                  : Object.fromEntries(f)
              }
            >
              {status === 'scheduled' ? (
                <Field name="schedule" type="datetime-local" label="Local date and time" />
              ) : (
                <Field name={dispute ? 'reason' : 'body'} label="Reason" min={5} type="area" />
              )}
            </Popup>
          ) : (
            <Action key={status} op="move" label={verbs[status]} confirm data={{ id: c.id, status }} />
          ),
        )}
      </div>
    </article>
  )
}
function Cases({ c, staff }: { c: Ticket; staff: boolean }) {
  const status = c.status === 'open' ? 'investigating' : 'resolved'
  return (
    <article className="panel stack">
      <h3>
        {c.kind} · {c.reason}
      </h3>
      <span className="tag">{c.status}</span>
      <p>{c.body}</p>
      <small>{c.need || c.application || c.contribution || c.id}</small>
      {c.decision && <p>{c.decision}</p>}
      {staff && c.status !== 'resolved' && c.kind !== 'dispute' && (
        <Popup
          op="resolve"
          label={status === 'resolved' ? 'Resolve' : 'Investigate'}
          data={{ id: c.id, status }}
          collect={(f) => ({ reason: f.get('reason'), erase: f.has('erase') })}
        >
          <Field name="reason" label="Decision or next steps" min={5} type="area" />
          {status === 'resolved' && c.kind === 'deletion' && (
            <Check
              name="erase"
              label="I verified this deletion request. Anonymize the profile and revoke access now."
            />
          )}
        </Popup>
      )}
    </article>
  )
}
function Administration() {
  const me = useAccount(),
    [page, set] = useState(0),
    q = useData<Admin>('admin', { page }),
    d = q.data,
    superuser = me.role === 'super_admin'
  if (!d) return <State error={q.error} loading={q.isPending} />
  return (
    <>
      <div className="row">
        {Object.entries(d.counts).map(([k, n]) => (
          <div className="panel" key={k}>
            <strong>{n}</strong> {t(k)}
          </div>
        ))}
      </div>
      <div className="panel stack">
        <h3>{t('Platform controls')}</h3>
        {(['publications', 'offers', 'live', 'money'] as const).map((k) => {
          if (!superuser && ['live', 'money'].includes(k)) return null
          const enable = !d.settings[k],
            label = (enable ? 'Enable ' : 'Disable ') + k
          return (
            <div className="between" key={k}>
              <span>
                {t(k)} · {t(enable ? 'Off' : 'On')}
              </span>
              {enable && ['live', 'money'].includes(k) ? (
                <Popup label={label} op="settings" data={{ [k]: true, approved: true }}>
                  <Check
                    required
                    name="approved"
                    label={
                      k === 'money'
                        ? 'Operator approved legal and institutional requirements for verified direct payments.'
                        : 'Operator approved privacy, verification procedures and institutional permissions.'
                    }
                  />
                </Popup>
              ) : (
                <Action op="settings" label={label} data={{ [k]: enable }} confirm style="outline" />
              )}
            </div>
          )
        })}
        {superuser && (
          <Action op="settings" label="Save retention" collect={(f) => Object.fromEntries(f)}>
            <Field
              label="Read notification retention in days"
              name="retention_days"
              type="number"
              min={7}
              max={3650}
              value={d.settings.retention_days}
            />
          </Action>
        )}
      </div>
      <details className="panel">
        <summary>{t('Categories and verification rules')}</summary>
        <div className="stack">
          {d.categories.map((c) => (
            <div className="between" key={c.name}>
              {c.name}
              <Action
                data={{ name: c.name, value: !c.active }}
                op="category"
                label={c.active ? 'Deactivate' : 'Activate'}
                style="outline"
              />
            </div>
          ))}
          <Action
            op="category"
            label="Add category"
            data={{ value: true }}
            collect={(f) => Object.fromEntries(f)}
          >
            <Field label="Category name" name="name" min={2} max={50} />
          </Action>
          {me.rules.map((r) => (
            <Popup
              key={r.kind}
              op="rule"
              label={r.kind}
              data={{ kind: r.kind }}
              collect={(f) => ({ instructions: f.get('instructions'), value: f.has('value') })}
            >
              <Field
                type="area"
                label="Instructions"
                name="instructions"
                value={r.instructions}
                min={5}
                max={500}
              />
              <Check name="value" checked={r.evidence} label="Require evidence" />
            </Popup>
          ))}
        </div>
      </details>
      <h3>{t('Users')}</h3>
      {d.accounts?.slice(0, 12).map((p) => (
        <div className="panel between" key={p.id}>
          <div>
            <b>{p.name}</b> · {p.role}
            <p className="small">{p.id}</p>
          </div>
          {p.id !== me.userId && !p.deleted_at && (superuser || p.role === 'member') && (
            <div className="row">
              <Action
                label={p.suspended ? 'Reactivate' : 'Suspend'}
                data={{ id: p.id, value: !p.suspended }}
                confirm
                op="suspend"
                style="outline"
              />
              {superuser && (
                <Popup
                  label="Permissions"
                  data={{ id: p.id }}
                  op="role"
                  collect={(f) => Object.fromEntries(f)}
                >
                  <Field
                    name="role"
                    label="Role"
                    options={['member', 'moderator', 'admin', 'super_admin']}
                    value={p.role}
                  />
                </Popup>
              )}
            </div>
          )}
        </div>
      ))}
      <h3>{t('Organizations')}</h3>
      {d.organizations?.slice(0, 12).map((o) => (
        <div className="between panel" key={o.id}>
          {o.name}
          <Action
            label={o.active ? 'Suspend' : 'Reactivate'}
            op="organization"
            data={{ id: o.id, value: !o.active }}
            confirm
            style="outline"
          />
        </div>
      ))}
      <h3>{t('Audit log')}</h3>
      <div className="tablewrap">
        <table>
          <thead>
            <tr>
              {['Time', 'Actor', 'Operation', 'Subject', 'Detail'].map((h) => (
                <th key={h}>{t(h)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.audit?.slice(0, 12).map((a) => (
              <tr key={a.id}>
                <td>{new Date(a.created).toLocaleString()}</td>
                <td>{a.actor}</td>
                <td>{a.operation}</td>
                <td>{a.subject}</td>
                <td>{a.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager
        page={page}
        set={set}
        count={Math.max(d.accounts?.length || 0, d.organizations?.length || 0, d.audit?.length || 0)}
      />
    </>
  )
}
function Content({ s }: { s: string }) {
  switch (s) {
    case 'settings':
      return <Settings />
    case 'admin':
      return <Administration />
    case 'applications':
    case 'verification':
      return (
        <>
          {s === 'applications' && <Apply />}
          <List<Application>
            section={s}
            render={(a) => <Verification a={a} review={s === 'verification'} />}
          />
        </>
      )
    case 'mine':
    case 'moderation':
      return (
        <>
          {s === 'mine' && <Create />}
          <List<Need> section={s} render={(n) => <ManageNeed n={n} review={s === 'moderation'} />} />
          {s === 'mine' && supa && <PrivateSamples />}
        </>
      )
    case 'saved':
      return <List<Need> section={s} grid render={(n) => <Card need={n} />} />
    case 'outgoing':
    case 'incoming':
    case 'disputes':
      return <List<Offer> section={s} render={(c) => <Contribution section={s} c={c} />} />
    case 'cases':
    case 'tickets':
      return <List<Ticket> section={s} render={(c) => <Cases staff={s === 'cases'} c={c} />} />
    case 'notifications':
      return (
        <>
          <Action label="Mark all as read" op="read" />
          <List<{ id: string; body: string; seen: boolean; created: string }>
            section={s}
            render={(n) => (
              <div className="panel between">
                <div>
                  {n.body}
                  <p>{new Date(n.created).toLocaleString()}</p>
                </div>
                {!n.seen && <Action op="read" data={{ id: n.id }} label="Mark as read" style="outline" />}
              </div>
            )}
          />
        </>
      )
  }
}
export default function Dashboard() {
  useTranslation()
  const me = useAccount(),
    s = useParams().section || 'outgoing'
  if (!me.userId) return <Navigate to="/login" replace />
  if (!me.profile)
    return (
      <section className="wrap section auth stack">
        <h2>{t('Create your profile')}</h2>
        <Profile />
        <SignOut />
      </section>
    )
  const nav: Record<string, string> = {
    outgoing: 'Contributions',
    saved: 'Saved',
    notifications: 'Notifications',
    applications: 'Verification',
    mine: 'My requests',
    incoming: 'Incoming',
    tickets: 'Support cases',
    settings: 'Settings',
  }
  if (me.staff)
    Object.assign(nav, {
      verification: 'Verify applicants',
      moderation: 'Review needs',
      cases: 'Investigations',
      disputes: 'Disputes',
    })
  if (me.admin) nav.admin = 'Administration'
  return (
    <section className="wrap dash section">
      <nav aria-label={t('Dashboard')}>
        {Object.entries(nav).map(([k, label]) => (
          <NavLink key={k} to={'/dashboard/' + k}>
            {t(label)}
          </NavLink>
        ))}
      </nav>
      <div className="stack">
        <div className="between">
          <h1>{t(nav[s] || 'Access restricted')}</h1>
          <SignOut />
        </div>
        {me.profile.suspended && (
          <p className="error">{t('Account suspended. Contact the operator to appeal.')}</p>
        )}
        {me.role && !me.staff && !me.profile.suspended && <MFA />}
        {Object.hasOwn(nav, s) && <Content key={s} s={s} />}
      </div>
    </section>
  )
}
