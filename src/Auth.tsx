import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useTranslation } from 'react-i18next'
import { supa, demo, env, explain, useAccount } from './api'
import { Action, CaseButton, Field, Check, toast } from './ui'
import { languages, language, t } from './i18n'
const schema = z.object({ email: z.email(), password: z.string().min(12).max(100) })
function Email({ recover }: { recover: boolean }) {
  const [mode, set] = useState(recover ? 'Update password' : 'Sign in'),
    [msg, note] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      schema.partial().superRefine((v, ctx) => {
        if (!recover && !v.email) ctx.addIssue({ code: 'custom', message: 'Required', path: ['email'] })
        if (mode !== 'Reset password' && !v.password)
          ctx.addIssue({ code: 'custom', message: 'Required', path: ['password'] })
      }),
    ),
    shouldUnregister: true,
  })
  return (
    <form
      className="stack"
      onSubmit={handleSubmit(async (values) => {
        const email = values.email || '',
          password = values.password || ''
        try {
          if (!supa) throw Error()
          const callback = location.origin + '/auth'
          const { error } = recover
            ? await supa.auth.updateUser({ password })
            : mode === 'Sign in'
              ? await supa.auth.signInWithPassword({ email, password })
              : mode === 'Register'
                ? await supa.auth.signUp({ email, password, options: { emailRedirectTo: callback } })
                : await supa.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/recover' })
          if (error) throw error
          if (recover || mode === 'Sign in') location.assign('/dashboard')
          else note(t('Check your inbox for next steps.'))
        } catch {
          note(explain(Error('AUTH')))
        }
      })}
    >
      {!recover && (
        <label>
          {t('Email')}
          <input type="email" autoComplete="email" required {...register('email')} />
        </label>
      )}
      {mode !== 'Reset password' && (
        <label>
          {t('Password · 12 characters minimum')}
          <input
            type="password"
            minLength={12}
            autoComplete={mode === 'Sign in' ? 'current-password' : 'new-password'}
            required
            {...register('password')}
          />
        </label>
      )}
      {!!Object.keys(errors).length && <p role="alert">{t('Check your email and password.')}</p>}
      <button className="btn" disabled={isSubmitting}>
        {t(mode)}
      </button>
      {!recover && (
        <div className="row">
          {['Sign in', 'Register', 'Reset password']
            .filter((v) => v !== mode)
            .map((v) => (
              <button
                className="link"
                type="button"
                key={v}
                onClick={() => {
                  set(v)
                  note('')
                }}
              >
                {t(v)}
              </button>
            ))}
        </div>
      )}
      {msg && <p role="status">{msg}</p>}
    </form>
  )
}
export function Profile() {
  const { profile: p } = useAccount()
  return (
    <Action
      op="profile"
      label={p ? 'Save' : 'Create profile'}
      collect={(fd) => ({
        name: fd.get('name'),
        language: fd.get('language'),
        alerts: fd.has('alerts'),
        accept: fd.has('accept'),
      })}
      after={() => location.reload()}
    >
      <Field label="Display name" name="name" min={2} max={80} value={p?.name} />
      <Field
        name="language"
        label="Language"
        value={p?.language || localStorage.getItem('language') || 'en'}
        options={Object.entries(languages)}
        change={language}
      />
      <Check name="alerts" checked={p?.alerts ?? true} label="In-app notifications" />
      {!p && (
        <>
          <div className="row">
            <Link className="link" to="/terms">
              {t('Terms')}
            </Link>
            <Link className="link" to="/privacy">
              {t('Privacy')}
            </Link>
          </div>
          <Check required name="accept" label="I accept the terms and privacy policy" />
        </>
      )}
    </Action>
  )
}
export function MFA() {
  const [factor, set] = useState(''),
    [qr, show] = useState(''),
    [err, report] = useState('')
  async function start() {
    try {
      if (!supa) return
      const { data, error } = await supa.auth.mfa.listFactors()
      if (error) throw error
      if (data.totp[0]) {
        set(data.totp[0].id)
        return
      }
      for (const f of data.all.filter((f) => f.factor_type === 'totp' && f.status === 'unverified'))
        await supa.auth.mfa.unenroll({ factorId: f.id })
      const result = await supa.auth.mfa.enroll({ factorType: 'totp' })
      if (result.error) throw result.error
      set(result.data.id)
      show(result.data.totp.qr_code)
    } catch {
      report(t('Authenticator setup failed. Sign in again.'))
    }
  }
  return (
    <div className="panel stack">
      <h3>{t('Staff verification')}</h3>
      {!factor ? (
        <button className="btn" onClick={start}>
          {t('Verify with authenticator')}
        </button>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            try {
              const code = String(new FormData(e.currentTarget).get('code'))
              const result = await supa!.auth.mfa.challengeAndVerify({ factorId: factor, code })
              if (result.error) throw result.error
              location.reload()
            } catch {
              report(t('Invalid or expired code. Try again.'))
            }
          }}
        >
          {qr && <img alt="Scan with your authenticator" width={220} src={qr} />}
          <Field name="code" label="Six-digit code" min={6} max={6} />
          <button className="btn">{t('Verify')}</button>
        </form>
      )}
      {err && <p role="alert">{err}</p>}
    </div>
  )
}
export function SignOut() {
  return (
    <button
      className="outline"
      onClick={async () => {
        if (supa) {
          const { error } = await supa.auth.signOut({ scope: 'local' })
          if (error) {
            toast(explain(error))
            return
          }
        }
        sessionStorage.removeItem('as')
        location.assign('/')
      }}
    >
      {t('Sign out')}
    </button>
  )
}
export function Settings() {
  return (
    <div className="panel stack">
      <Profile />
      <div className="row">
        <CaseButton kind="privacy" />
        <CaseButton kind="deletion" />
        <SignOut />
      </div>
    </div>
  )
}
export default function Auth() {
  useTranslation()
  const me = useAccount(),
    path = useLocation(),
    recover = path.pathname === '/recover' && env.VITE_EMAIL_AUTH === 'true'
  const [error, set] = useState(/[?&#]error/.test(path.search + path.hash))
  if (!recover && me.userId) return <Navigate to="/dashboard" replace />
  return (
    <section className="wrap auth section">
      <div className="panel stack">
        <h1>{t(recover ? 'Recover account' : 'Sign in')}</h1>
        {error && (
          <p className="error" role="alert">
            {explain(Error('AUTH'))}
          </p>
        )}
        {demo ? (
          <>
            <p>
              {t('Choose a fictional local account. Staff sessions simulate MFA for demonstration only.')}
            </p>
            {[
              'Member',
              'Requester',
              'Moderator',
              'Super administrator',
              'Second member',
              'Administrator',
            ].map((r, i) => (
              <button
                key={r}
                className="outline"
                onClick={() => {
                  sessionStorage.setItem('as', String(i + 1))
                  location.assign('/dashboard')
                }}
              >
                {t(r)}
              </button>
            ))}
          </>
        ) : (
          <>
            {!recover && (
              <button
                className="btn"
                onClick={async () => {
                  try {
                    const result = await supa!.auth.signInWithOAuth({
                      provider: 'google',
                      options: { redirectTo: location.origin + '/auth' },
                    })
                    if (result.error) set(true)
                  } catch {
                    set(true)
                  }
                }}
              >
                {t('Continue with Google')}
              </button>
            )}
            {env.VITE_EMAIL_AUTH === 'true' && <Email recover={recover} />}
          </>
        )}
      </div>
    </section>
  )
}
