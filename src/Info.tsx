import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { brand, demo, env } from './api'
import { Steps } from './Discovery'
import { t } from './i18n'
const pages: Record<string, string[]> = {
  how: [
    'How it works',
    'Apply under Verification to request help. Organizations must demonstrate authority. Each need is reviewed before publication.',
  ],
  trust: [
    'Trust and safety',
    'Verification reduces risk but cannot guarantee legitimacy. Staff check the requester, institutional authority and each need independently.',
    'Do not share identity numbers, health records, passwords or bank details in public descriptions. Meet in an agreed public location. Never transfer money based on a message.',
    'Sign in, open the need and select Report abuse. Use Disputed on an active contribution for delivery issues. You can follow reviews under Support cases.',
  ],
  about: [
    'About',
    'An independent community exchange for Sri Lanka. Individuals and authorized representatives can seek goods, services and volunteer time. We do not represent a government authority.',
  ],
  contact: [
    'Contact',
    'For account access, reporting and privacy help, contact the operator. Include only the request reference and a short description.',
  ],
  help: [
    'Help',
    'To offer help, sign in, choose a verified need and select an item. Wait for acceptance before making delivery arrangements. Mark it delivered only after the handover.',
    'Requesters confirm received quantities under Incoming. To correct a decision, open your application or request and select Appeal decision. Contact the operator if your account is inaccessible.',
  ],
  terms: [
    'Terms',
    'Version 1 · Only post accurate information you are authorized to share. Submit only images you have permission to publish. Do not impersonate an institution, solicit off-platform payments or provide unsafe goods.',
    'Pledges are voluntary. Confirm only actual deliveries. This platform does not hold or distribute funds or issue tax receipts. The operator may suspend content and accounts for investigation. Appeal through your dashboard.',
  ],
  privacy: [
    'Privacy',
    'Version 1 · We use your authentication identity, display name, preferences and activity to operate the exchange and prevent abuse. Requesters and authorized staff can identify donors. Donor names are never listed publicly.',
    'Public information includes approved request text, location, images, organization and progress. Verification evidence is restricted to the applicant and authorized staff. Reviewers record decisions and internal notes. Avoid sensitive documents.',
    'Supabase processes account, database and storage information. Cloudflare provides delivery and bot checks. Google processes Google sign-in. Processing may occur abroad.',
    'Use Settings for access, correction or deletion requests. We retain records needed for safety, dispute resolution and accountability. Read notifications are removed according to the operator retention schedule. Contact the operator about specific retention periods.',
  ],
}
export default function Info() {
  useTranslation()
  const path = useLocation().pathname.slice(1),
    [title, ...body] = pages[path] || ['Page not found']
  return (
    <section className="wrap section">
      <div className="narrow stack">
        <h1>{t(title)}</h1>
        {body.map((b) => (
          <p key={b}>{t(b)}</p>
        ))}
        {['contact', 'privacy', 'help', 'terms'].includes(path) &&
          (demo ? (
            <p>
              {brand} · {t('Local demo only. No external operator is connected.')}
            </p>
          ) : (
            <a className="link" href={'mailto:' + env.VITE_CONTACT}>
              {env.VITE_CONTACT}
            </a>
          ))}
        <div className="row">
          <Link className="btn" to="/needs">
            {t('Explore needs')}
          </Link>
          <Link className="outline" to="/dashboard">
            {t('Dashboard')}
          </Link>
        </div>
      </div>
      {path === 'how' && (
        <div className="section">
          <Steps />
        </div>
      )}
    </section>
  )
}
