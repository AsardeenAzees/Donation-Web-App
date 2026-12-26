import { useState, useRef, useEffect, lazy, Suspense, type ReactNode, type FormEvent } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Link, useNavigate } from 'react-router-dom'
import { X, ChevronLeft, ChevronRight, FileImage, ShieldCheck, ImageOff } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { cache, demo, env, exchange, explain, useAccount, type Payload } from './api'
import { t } from './i18n'
import type { Media } from './model'
const Turnstile = lazy(() => import('@marsidev/react-turnstile').then((m) => ({ default: m.Turnstile })))
export function Modal({
  trigger,
  title,
  children,
  style = 'btn',
  open,
  onChange,
}: {
  trigger?: ReactNode
  title: string
  children: ReactNode
  style?: string
  open?: boolean
  onChange?: (open: boolean) => void
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onChange}>
      {trigger && <Dialog.Trigger className={style}>{trigger}</Dialog.Trigger>}
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content aria-describedby={undefined} className="dialog">
          <div className="between">
            <Dialog.Title>{t(title)}</Dialog.Title>
            <Dialog.Close className="icon" aria-label={t('Close')}>
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export function Field({
  label,
  name,
  type = 'text',
  value,
  options,
  optional = false,
  min,
  max,
  hint,
  change,
  children,
}: {
  label: string
  name: string
  type?: string
  value?: string | number
  options?: (string | [string, string])[]
  optional?: boolean
  min?: number
  max?: number
  hint?: string
  change?: (v: string) => void
  children?: ReactNode
}) {
  const attrs = { name, required: !optional, defaultValue: value }
  return (
    <label>
      {t(label)}
      {children ||
        (options ? (
          <select {...attrs} onChange={(e) => change?.(e.target.value)}>
            {options.map((o) => (
              <option key={String(o)} value={typeof o === 'string' ? o : o[0]}>
                {t(typeof o === 'string' ? o : o[1])}
              </option>
            ))}
          </select>
        ) : type === 'area' ? (
          <textarea {...attrs} minLength={min} maxLength={max || 2000} />
        ) : (
          <input
            {...attrs}
            type={type}
            min={type === 'number' ? min : undefined}
            max={type === 'number' ? max : undefined}
            minLength={min}
            maxLength={max || 200}
          />
        ))}
      {hint && <small>{t(hint)}</small>}
    </label>
  )
}
export function Check({
  name,
  label,
  checked,
  required,
}: {
  name: string
  label: string
  checked?: boolean
  required?: boolean
}) {
  return (
    <label className="check">
      <input name={name} type="checkbox" defaultChecked={checked} required={required} />
      {t(label)}
    </label>
  )
}
export function State({
  error,
  loading,
  empty,
  children,
  retry,
}: {
  error?: unknown
  loading?: boolean
  empty?: boolean
  children?: ReactNode
  retry?: () => void
}) {
  if (error)
    return (
      <div role="alert" className="notice error">
        {explain(error)} <button onClick={retry || (() => location.reload())}>{t('Retry')}</button>
      </div>
    )
  if (loading) return <div className="skeleton" role="status" aria-label={t('Loading')} />
  if (empty) return <div className="notice">{t('Nothing to show here yet.')}</div>
  return children
}
export function Pager({ page, count, set }: { page: number; count: number; set: (n: number) => void }) {
  return (
    !!(page || count > 12) && (
      <nav className="row pager">
        <button className="outline" disabled={!page} onClick={() => set(page - 1)}>
          <ChevronLeft />
          {t('Previous')}
        </button>
        {page + 1}
        <button className="outline" disabled={count <= 12} onClick={() => set(page + 1)}>
          {t('Next')}
          <ChevronRight />
        </button>
      </nav>
    )
  )
}
export function toast(text: string) {
  window.dispatchEvent(new CustomEvent('notice', { detail: text }))
}
export function Notices() {
  const [msg, set] = useState('')
  useEffect(() => {
    let timer: number
    function show(e: Event) {
      set((e as CustomEvent).detail)
      clearTimeout(timer)
      timer = window.setTimeout(() => set(''), 3800)
    }
    window.addEventListener('notice', show)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('notice', show)
    }
  }, [])
  return <div role="status">{msg && <div className="toast">{msg}</div>}</div>
}
type ActionProps = {
  op: string
  label: string
  data?: Payload
  collect?: (fd: FormData) => Payload
  children?: ReactNode
  after?: (id: string) => void
  style?: string
  confirm?: boolean
}
export function Action({ op, label, data, collect, children, after, style = 'btn', confirm }: ActionProps) {
  const [busy, setBusy] = useState(false),
    [err, setErr] = useState(''),
    [captcha, setCaptcha] = useState(''),
    [attempt, bump] = useState(0),
    [asking, ask] = useState(false)
  const key = useRef({ fingerprint: '', nonce: '' }),
    form = useRef<HTMLFormElement>(null)
  const challenge = !demo && ['profile', 'case', 'file', 'pledge', 'apply', 'draft'].includes(op)
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    if (confirm && !asking) {
      ask(true)
      return
    }
    ask(false)
    setBusy(true)
    setErr('')
    const fd = new FormData(e.currentTarget)
    try {
      const p = { ...data, ...collect?.(fd) }
      let file: string | undefined
      if (op === 'file') {
        const image = fd.get('file') as File
        if (image.size > 2097152 || image.type !== 'image/jpeg') throw Error('INVALID_IMAGE')
        file = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(String(reader.result).split(',')[1])
          reader.onerror = () => reject(Error('INVALID_IMAGE'))
          reader.readAsDataURL(image)
        })
      }
      const fingerprint = JSON.stringify({ op, p, file })
      if (key.current.fingerprint !== fingerprint) key.current = { nonce: crypto.randomUUID(), fingerprint }
      const nonce = key.current.nonce
      if (file) p.id = nonce
      const result = await exchange<{ id: string }>({ op, p, nonce, captcha, file })
      key.current.fingerprint = ''
      form.current?.reset()
      await cache.invalidateQueries()
      toast(t('Changes saved'))
      after?.(result.id)
    } catch (error) {
      setErr(explain(error))
    } finally {
      setBusy(false)
      setCaptcha('')
      bump((a) => a + 1)
    }
  }
  return (
    <form className={children ? 'stack' : 'inline-action'} onSubmit={submit} ref={form}>
      {children}
      {challenge && (
        <Suspense>
          <Turnstile
            key={attempt}
            siteKey={env.VITE_TURNSTILE_SITE_KEY}
            options={{ size: 'flexible' }}
            onSuccess={setCaptcha}
            onExpire={() => setCaptcha('')}
            onError={() => setErr(explain(Error('CAPTCHA')))}
          />
        </Suspense>
      )}
      {err && (
        <p role="alert" className="error">
          {err}
        </p>
      )}
      <button className={style} disabled={busy || (challenge && !captcha)}>
        {busy ? '…' : t(label)}
      </button>
      {confirm && (
        <Modal title={label} open={asking} onChange={ask}>
          <p>{t('Confirm this action?')}</p>
          <button type="button" className="btn" onClick={() => form.current?.requestSubmit()}>
            {t('Confirm')}
          </button>
        </Modal>
      )}
    </form>
  )
}
export function Popup(props: ActionProps & { trigger?: ReactNode; button?: string }) {
  const [open, set] = useState(false)
  return (
    <Modal
      open={open}
      onChange={set}
      title={props.label}
      trigger={props.trigger || t(props.label)}
      style={props.button || 'outline'}
    >
      <Action
        {...props}
        after={(id) => {
          set(false)
          props.after?.(id)
        }}
      />
    </Modal>
  )
}
export function PrivateImage({ id }: { id: string }) {
  const { data, error } = useQuery({
    queryKey: ['media', id],
    queryFn: () => exchange<{ url: string }>({ media: id }),
    refetchInterval: false,
  })
  return error ? (
    <span className="error">
      <ImageOff /> {t('Image unavailable')}
    </span>
  ) : data ? (
    <img src={data.url} alt={t('Request attachment')} />
  ) : (
    <div className="skeleton" />
  )
}
export function Files({ items, editable }: { items: Media[]; editable?: boolean }) {
  return (
    <div className="row">
      {items.map((m, i) => (
        <div className="row" key={m.id}>
          <Modal
            title={m.purpose}
            trigger={
              <>
                <FileImage />
                {t(m.purpose)} {i + 1}
              </>
            }
            style="outline"
          >
            <PrivateImage id={m.id} />
          </Modal>
          {editable && (
            <Action
              op="retire_file"
              label={'Remove ' + m.purpose + ' ' + (i + 1)}
              data={{ id: m.id }}
              confirm
              style="outline"
            />
          )}
        </div>
      ))}
    </div>
  )
}
export function Upload({ data, purpose }: { data: Payload; purpose: string }) {
  return (
    <Popup label={'Upload ' + purpose} op="file" data={{ ...data, purpose }}>
      <label>
        {t('JPEG only · up to 2 MB and 3 megapixels')}
        <input required type="file" accept="image/jpeg" name="file" />
      </label>
      <small>
        {t('Exclude private identifiers and medical records. Photos become public after approval.')}
      </small>
    </Popup>
  )
}
export function CaseButton({ kind, id }: { kind: string; id?: string }) {
  const account = useAccount(),
    nav = useNavigate()
  const label =
    kind === 'report'
      ? 'Report abuse'
      : kind === 'appeal'
        ? 'Appeal decision'
        : kind === 'privacy'
          ? 'Privacy request'
          : 'Request deletion'
  return !account.profile ? (
    <Link className="link" to="/login">
      {t(label)}
    </Link>
  ) : (
    <Popup
      op="case"
      label={label}
      data={{ kind, id }}
      collect={(fd) => ({ reason: fd.get('reason') || kind, body: fd.get('body') })}
      after={() => nav('/dashboard/tickets')}
    >
      {kind === 'report' && (
        <Field label="Reason" name="reason" options={['Fraud', 'Unsafe', 'Duplicate', 'Privacy', 'Other']} />
      )}
      <Field label="Details" name="body" type="area" min={5} />
    </Popup>
  )
}
export function Verified() {
  return (
    <span className="verified">
      <ShieldCheck size={16} />
      {t('Verified')}
    </span>
  )
}
