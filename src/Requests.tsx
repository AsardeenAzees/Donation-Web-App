import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccount, useData } from './api'
import { Action, Check, CaseButton, Field, Files, Popup, State, Upload } from './ui'
import { kinds, type Application, type Need, type Item } from './model'
import { t } from './i18n'
export function Apply({ a }: { a?: Application }) {
  const me = useAccount(),
    [kind, set] = useState(a?.kind || 'Individual')
  const rule = me.rules.find((r) => r.kind === kind)!
  return (
    <Popup
      button="btn"
      label={a ? 'Edit or renew' : 'Start verification'}
      op="apply"
      data={{ id: a?.id, kind }}
      collect={(f) => Object.fromEntries(f)}
    >
      {!a && (
        <Field
          name="kind"
          label="Requester type"
          value={kind}
          change={set}
          options={me.rules.map((r) => r.kind)}
        />
      )}
      <p className="notice">
        {rule.instructions} {rule.evidence && t('Evidence required.')}
      </p>
      {kind !== 'Individual' && (
        <>
          <Field name="name" label="Organization name" value={a?.name} min={3} max={100} />
          <Field
            name="reference"
            label="Registration or authorization reference"
            min={2}
            max={120}
            value={a?.reference}
          />
          <Field name="contact" label="Independent institutional contact" min={5} value={a?.contact} />
        </>
      )}
      <Field
        name="statement"
        label="Your role, authority and purpose"
        min={10}
        value={a?.statement}
        type="area"
        hint="Avoid NIC numbers and medical details. Employment alone does not authorize fundraising."
      />
      {a?.eligible && (
        <small>{t('Renewal hides your published requests until you are approved again.')}</small>
      )}
    </Popup>
  )
}
export function Verification({ a, review }: { a: Application; review: boolean }) {
  const me = useAccount(),
    id = a.id
  const canEdit =
    ['draft', 'information', 'expired', 'rejected'].includes(a.status) ||
    (a.status === 'approved' && Date.parse(a.expires) < Date.now() + 30 * 86400000)
  const choices =
    (
      {
        submitted: ['reviewing'],
        reviewing: a.reviewer === me.userId ? ['information', 'approved', 'rejected'] : ['reviewing'],
        approved: ['suspended', 'revoked'],
        suspended: ['reviewing', 'revoked'],
      } as Record<string, string[]>
    )[a.status] || []
  return (
    <article className="panel stack">
      <div className="between">
        <h3>{a.name || t(a.kind)}</h3>
        <span className="tag">{t(a.status)}</span>
      </div>
      <small>
        {a.representative} · {a.kind} · {id}
      </small>
      <p>{a.statement}</p>
      {a.contact && (
        <p>
          {a.reference} · {a.contact}
        </p>
      )}
      {a.expires && (
        <small>
          {t('Valid until')} {a.expires.slice(0, 10)}
        </small>
      )}
      {a.reason && <p className="notice">{a.reason}</p>}
      <Files items={a.media} editable={!review && a.status === 'draft'} />
      {a.reviews?.map((r, i) => (
        <small key={i}>
          {r.decision} · {r.notes}
        </small>
      ))}
      <div className="row">
        {review ? (
          a.owner !== me.userId &&
          choices.map((status) => (
            <Popup
              key={status}
              label={status === 'reviewing' ? 'Assign to me' : status}
              op="verify"
              data={{ id, status }}
              collect={(fd) => ({ ...Object.fromEntries(fd), independent: fd.has('independent') })}
            >
              {status === 'approved' && (
                <>
                  <Check required name="checked" label="Identity, need and evidence checked" />
                  {a.kind !== 'Individual' && (
                    <Check
                      name="independent"
                      required
                      label="I independently confirmed authority through an official channel"
                    />
                  )}
                </>
              )}
              <Field name="reason" label="Reason shared with applicant" min={2} max={400} />
              <Field name="notes" label="Private review notes" min={2} type="area" />
            </Popup>
          ))
        ) : (
          <>
            {canEdit && <Apply a={a} />}
            {a.status === 'draft' && (
              <>
                <Upload data={{ application: id }} purpose="authorization" />
                <Action op="submit" data={{ id }} label="Submit application" confirm />
              </>
            )}
            {['rejected', 'suspended', 'revoked'].includes(a.status) && <CaseButton kind="appeal" id={id} />}
          </>
        )}
      </div>
    </article>
  )
}
function ItemFields({ item, index }: { item?: Item; index: number }) {
  const me = useAccount(),
    [method, set] = useState(item?.kind || 'Goods')
  return (
    <fieldset className="panel stack">
      <legend>
        {t('Item')} {index + 1}
      </legend>
      <Field name="label" label="Item name" min={2} max={80} value={item?.label} />
      <Field
        label="Type"
        name="kind"
        value={method}
        options={kinds.slice(0, me.settings.money ? 4 : 3)}
        change={set}
      />
      {method === 'Money' ? (
        <input type="hidden" name="unit" value="LKR cents" />
      ) : (
        <Field label="Unit" name="unit" value={item?.unit} max={24} />
      )}
      <Field
        name="target"
        label={method === 'Money' ? 'Target in LKR cents' : 'Target'}
        type="number"
        min={1}
        max={1000000000}
        value={item?.target}
      />
    </fieldset>
  )
}
export function Editor({ n, apps }: { n?: Need; apps: Application[] }) {
  const me = useAccount(),
    [count, set] = useState(n?.items.length || 1)
  return (
    <Popup
      op="draft"
      label={n ? 'Edit draft' : 'Create request'}
      button="btn"
      data={{ id: n?.id }}
      collect={(fd) => ({
        ...Object.fromEntries(fd),
        items: Array.from({ length: count }, (_, i) => ({
          id: n?.items[i]?.id,
          ...Object.fromEntries(['label', 'unit', 'kind', 'target'].map((k) => [k, fd.getAll(k)[i]])),
        })),
      })}
    >
      <p>
        {t(
          'Save a draft, attach evidence, then send it for review. All text except payment instructions is public after approval.',
        )}
      </p>
      {n && (
        <p className="notice">
          {t('Editing withdraws publication. Existing contributed items must be preserved.')}
        </p>
      )}
      {!n && (
        <Field
          label="Verified requester"
          name="application"
          options={apps.map((a) => [a.id, a.name || a.kind])}
        />
      )}
      <Field name="title" label="Request title" min={5} max={120} value={n?.title} />
      <Field name="description" label="Description" type="area" min={10} value={n?.description} />
      <Field name="justification" label="Justification" type="area" min={5} value={n?.justification} />
      <div className="formgrid">
        <Field name="category" label="Category" options={me.categories} value={n?.category} />
        <Field
          name="district"
          label="District"
          options={me.locations.map((l) => [l.district, l.district + ' · ' + l.province])}
          value={n?.district}
        />
        <Field name="priority" label="Priority" options={['Standard', 'Urgent']} value={n?.priority} />
        <Field name="deadline" label="Deadline" type="date" value={n?.deadline} />
      </div>
      <Field name="location" label="Public location" min={2} max={160} value={n?.location} />
      <Field
        name="arrangements"
        label="Delivery or service arrangements"
        type="area"
        min={5}
        max={500}
        value={n?.arrangements}
      />
      {Array.from({ length: count }, (_, i) => (
        <ItemFields key={i} index={i} item={n?.items[i]} />
      ))}
      <div className="row">
        <button type="button" className="outline" disabled={count === 12} onClick={() => set(count + 1)}>
          {t('Add item')}
        </button>
        <button type="button" className="outline" disabled={count === 1} onClick={() => set(count - 1)}>
          {t('Remove last')}
        </button>
      </div>
      {me.settings.money && (
        <Field
          name="payment"
          label="Direct recipient instructions for money items only"
          hint="Requires independent re-verification. Never enter card details."
          optional
          value={n?.payment}
          max={500}
        />
      )}
    </Popup>
  )
}
export function Create() {
  const q = useData<Application[]>('applications'),
    approved = q.data?.filter((a) => a.eligible)
  return (
    <State loading={q.isPending} error={q.error}>
      {approved?.length ? (
        <Editor apps={approved} />
      ) : (
        <Link className="notice link" to="/dashboard/applications">
          {t('Verify your identity or institution to start a request')} →
        </Link>
      )}
    </State>
  )
}
export function ManageNeed({ n, review }: { n: Need; review: boolean }) {
  const me = useAccount(),
    id = n.id,
    s = n.status
  const actions =
    (
      {
        pending: ['published', 'changes', 'rejected'],
        published: ['suspended'],
        in_progress: ['suspended'],
        suspended: ['changes'],
        fulfilled: ['completed', 'suspended'],
        completed: ['suspended'],
      } as Record<string, string[]>
    )[s] || []
  return (
    <article className="panel stack">
      <div className="between">
        <h3>
          #{n.ref} {n.title}
        </h3>
        <span className="tag">
          {t(s)} · v{n.revision}
        </span>
      </div>
      <small>
        {n.requester} · {n.category} · {n.priority} · {n.deadline} · {n.location}, {n.district}
      </small>
      {n.duplicate && <p className="error">{t('Possible duplicate in this district')}</p>}
      <p>{n.description}</p>
      <p>{n.justification}</p>
      <p>{n.arrangements}</p>
      {n.payment && <p>{n.payment}</p>}
      {n.reason && <p className="notice">{n.reason}</p>}
      {n.items.map((i) => (
        <div key={i.id}>
          <b>{i.label}</b> · {i.kind} · {i.confirmed}/{i.target} {i.unit}
          <progress max={i.target} value={i.confirmed} aria-label={i.label} />
          <small>
            {i.pledged} {t('pledged')} · {i.reserved} {t('reserved')} · {i.remaining} {t('available')}
          </small>
        </div>
      ))}
      <Files items={n.media} editable={!review && s === 'draft'} />
      {n.updates.map((item) => (
        <div className="row" key={item.id}>
          {item.body}{' '}
          {!item.approved &&
            (review ? (
              <Action op="approve_update" label="Approve update" data={{ id, update: item.id }} />
            ) : (
              <small>{t('Pending review')}</small>
            ))}
        </div>
      ))}
      <div className="row">
        {review ? (
          n.owner !== me.userId &&
          actions.map((status) => (
            <Popup
              key={status}
              label={status === 'published' ? 'Publish' : status === 'changes' ? 'Request changes' : status}
              op="transition"
              data={{ id, status }}
              collect={(fd) => ({ reason: fd.get('reason'), independent: fd.has('independent') })}
            >
              {status === 'published' && (
                <>
                  <Check
                    required
                    name="checked"
                    label="Checked beneficiary, targets, location, images and arrangements"
                  />
                  {n.payment && (
                    <Check
                      required
                      name="independent"
                      label="Recipient and payment destination independently verified"
                    />
                  )}
                </>
              )}
              <Field name="reason" label="Decision reason" min={2} max={400} />
            </Popup>
          ))
        ) : (
          <>
            {['draft', 'changes', 'rejected', 'published', 'in_progress', 'expired'].includes(s) && (
              <Editor n={n} apps={[]} />
            )}
            {s === 'draft' && (
              <>
                <Upload data={{ need: id }} purpose="photo" />
                <Upload data={{ need: id }} purpose="support" />
                <Action confirm op="transition" label="Send for review" data={{ id, status: 'pending' }} />
              </>
            )}
            {['published', 'in_progress', 'fulfilled'].includes(s) && (
              <Popup
                label="Post update"
                op="update"
                data={{ id }}
                collect={(fd) => ({ body: fd.get('body') })}
              >
                <Field type="area" name="body" label="Update for review" min={5} max={800} />
              </Popup>
            )}
            {s === 'fulfilled' && <Upload data={{ need: id }} purpose="completion" />}
            {['suspended', 'rejected'].includes(s) && <CaseButton id={id} kind="appeal" />}
            {['draft', 'pending', 'changes', 'published', 'in_progress'].includes(s) && (
              <Action
                style="outline"
                confirm
                label="Cancel request"
                op="transition"
                data={{ id, status: 'cancelled' }}
              />
            )}
            {['rejected', 'completed', 'cancelled', 'expired'].includes(s) && (
              <Action
                style="outline"
                confirm
                label="Archive"
                op="transition"
                data={{ id, status: 'archived' }}
              />
            )}
          </>
        )}
      </div>
    </article>
  )
}
