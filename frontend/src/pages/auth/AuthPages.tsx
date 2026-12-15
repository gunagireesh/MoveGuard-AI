import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Button from '../../components/ui/Button'
import LanguagePicker from '../../components/settings/LanguagePicker'
import { PERSON_LIMITS, usePerson } from '../../features/account/personStore'
import { useAuth, type AuthProblem, type AuthResult } from '../../features/auth/authContext'
import { useT, type Key } from '../../i18n'

type Problem = AuthProblem | 'name' | 'age'

function Shell({ title, children }: { title: Key; children: ReactNode }) {
  const t = useT()
  return (
    <main className="auth">
      <div className="auth__box">
        <p className="auth__brand">
          <img src="/favicon.svg" alt="" width={36} height={36} /> MoveGuard <span>AI</span>
        </p>
        <h1 className="h1">{t(title)}</h1>
        {children}
        <p className="note">{t('c.disclaimer')}</p>
        <LanguagePicker />
        <Link to="/about" className="link">{t('pr.about')}</Link>
      </div>
    </main>
  )
}
function Field({ label, hint, ...input }: { label: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      <input className="input" {...input} />
      {hint && <small>{hint}</small>}
    </label>
  )
}
function Password({ label, value, onChange, fresh }: { label: string; value: string; onChange: (v: string) => void; fresh?: boolean }) {
  const t = useT()
  const [show, setShow] = useState(false)
  return (
    <div className="stack stack--tight">
      <Field label={label} hint={fresh ? t('auth.passwordHint') : undefined} type={show ? 'text' : 'password'} required minLength={fresh ? 8 : undefined} maxLength={72} autoComplete={fresh ? 'new-password' : 'current-password'} value={value} onChange={(e) => onChange(e.target.value)} />
      <label className="toggle">
        <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> {t('auth.show')}
      </label>
    </div>
  )
}
const Problem_ = ({ p }: { p: Problem | null }) => {
  const t = useT()
  return p ? <p className="note note--bad" role="alert">{t(`auth.err.${p}`)}</p> : null
}

/** Runs one request at a time and keeps its problem for the form. */
function useRun() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const run = async (f: () => Promise<AuthResult>) => {
    setBusy(true)
    setProblem(null)
    const r = await f()
    setBusy(false)
    if (!r.ok) setProblem(r.problem)
    return r
  }
  return { busy, problem, setProblem, run }
}

export function Login() {
  const t = useT()
  const auth = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/'
  const { busy, problem, run } = useRun()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [resent, setResent] = useState(false)
  if (auth.status === 'signed-in') return <Navigate to={from} replace />
  return (
    <Shell title="auth.login">
      {auth.expired && <p className="note note--warn" role="status">{t('auth.expiredSession')}</p>}
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => auth.login(email.trim(), password)) }}>
        <Field label={t('auth.email')} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Password label={t('auth.password')} value={password} onChange={setPassword} />
        <Problem_ p={problem} />
        {problem === 'unconfirmed' && (
          <Button variant="secondary" disabled={busy || resent} onClick={() => void run(() => auth.resendConfirmation(email.trim())).then((r) => setResent(r.ok))}>{t(resent ? 'auth.sent' : 'auth.resend')}</Button>
        )}
        <Button type="submit" disabled={busy}>{busy ? t('c.loading') : t('auth.login')}</Button>
      </form>
      <Link to="/auth/forgot" className="link">{t('auth.forgot')}</Link>
      <p>{t('auth.noAccount')} <Link to="/auth/register" className="link">{t('auth.register')}</Link></p>
    </Shell>
  )
}

export function Register() {
  const t = useT()
  const auth = useAuth()
  const { language } = usePerson()
  const { busy, problem, setProblem, run } = useRun()
  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [agreed, setAgreed] = useState(false)
  const [sent, setSent] = useState(false)
  const [again, setAgain] = useState(false)
  if (auth.status === 'signed-in') return <Navigate to="/onboarding" replace />
  if (sent) {
    return (
      <Shell title="auth.checkEmail">
        <p className="lead" role="status">{t('auth.checkEmailText', { email: email.trim() })}</p>
        <Problem_ p={problem} />
        <Button variant="secondary" disabled={busy || again} onClick={() => void run(() => auth.resendConfirmation(email.trim())).then((r) => setAgain(r.ok))}>{t(again ? 'auth.sent' : 'auth.resend')}</Button>
        <Link to="/auth/login" className="link">{t('auth.login')}</Link>
      </Shell>
    )
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const n = Number(age)
    if (name.trim().length < 2) return setProblem('name')
    if (!Number.isInteger(n) || n < PERSON_LIMITS.age[0] || n > PERSON_LIMITS.age[1]) return setProblem('age')
    if (password.length < 8) return setProblem('weak')
    void run(() => auth.register({ email: email.trim(), password, fullName: name.trim(), age: n, language })).then((r) => r.ok && r.needsConfirmation && setSent(true))
  }
  return (
    <Shell title="auth.register">
      <form className="stack" onSubmit={submit}>
        <Field label={t('auth.fullName')} required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        <Field label={t('auth.age')} required inputMode="numeric" maxLength={3} value={age} onChange={(e) => setAge(e.target.value.replace(/\D/g, ''))} />
        <Field label={t('auth.email')} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Password fresh label={t('auth.password')} value={password} onChange={setPassword} />
        <details className="fold fold--plain">
          <summary>{t('auth.why')}</summary>
          <p className="note">{t('auth.whyText')}</p>
        </details>
        <label className="toggle toggle--block">
          <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /> <span>{t('auth.consent')}</span>
        </label>
        <Problem_ p={problem} />
        <Button type="submit" disabled={busy || !agreed}>{busy ? t('c.loading') : t('auth.register')}</Button>
      </form>
      <p>{t('auth.haveAccount')} <Link to="/auth/login" className="link">{t('auth.login')}</Link></p>
    </Shell>
  )
}

export function Forgot() {
  const t = useT()
  const auth = useAuth()
  const { busy, problem, run } = useRun()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  return (
    <Shell title="auth.reset">
      {sent ? (
        <p className="lead" role="status">{t('auth.checkEmailText', { email: email.trim() })}</p>
      ) : (
        <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => auth.sendReset(email.trim())).then((r) => setSent(r.ok)) }}>
          <Field label={t('auth.email')} type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Problem_ p={problem} />
          <Button type="submit" disabled={busy}>{t('auth.sendLink')}</Button>
        </form>
      )}
      <Link to="/auth/login" className="link">{t('auth.login')}</Link>
    </Shell>
  )
}

/** Opened from the link in the e-mail, or from the profile while signed in. */
export function Reset() {
  const t = useT()
  const auth = useAuth()
  const navigate = useNavigate()
  const { busy, problem, run } = useRun()
  const [password, setPassword] = useState('')
  const [done, setDone] = useState(false)
  if (auth.status === 'loading') return <Shell title="auth.setNew"><p>{t('c.loading')}</p></Shell>
  if (done) return <Shell title="auth.changed"><Button onClick={() => void navigate('/', { replace: true })}>{t('c.next')}</Button></Shell>
  if (auth.status !== 'signed-in') {
    return (
      <Shell title="auth.setNew">
        <p className="note note--warn" role="alert">{t('auth.linkExpired')}</p>
        <Button to="/auth/forgot">{t('auth.reset')}</Button>
      </Shell>
    )
  }
  return (
    <Shell title="auth.setNew">
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => auth.setPassword(password)).then((r) => setDone(r.ok)) }}>
        <Password fresh label={t('auth.newPassword')} value={password} onChange={setPassword} />
        <Problem_ p={problem} />
        <Button type="submit" disabled={busy || password.length < 8}>{t('c.save')}</Button>
      </form>
    </Shell>
  )
}
