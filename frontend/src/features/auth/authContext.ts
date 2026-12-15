import { createContext, useContext } from 'react'

export type AuthStatus = 'disabled' | 'loading' | 'signed-out' | 'signed-in'
/** Texts: `auth.err.<code>`. */
export type AuthProblem = 'invalid' | 'unconfirmed' | 'exists' | 'weak' | 'same_password' | 'rate' | 'network' | 'expired' | 'email' | 'unknown'
export type AuthResult = { ok: true; needsConfirmation?: boolean } | { ok: false; problem: AuthProblem }

export interface AuthApi {
  /** disabled = accounts are not set up, data stays on this device. */
  status: AuthStatus
  user: { id: string; email: string } | null
  /** True after the user opened the link in a password-reset e-mail. */
  recovering: boolean
  /** True when a session ended by itself, so the login page can say why. */
  expired: boolean
  register: (a: { email: string; password: string; fullName: string; age: number; language: string }) => Promise<AuthResult>
  login: (email: string, password: string) => Promise<AuthResult>
  logout: () => Promise<void>
  sendReset: (email: string) => Promise<AuthResult>
  resendConfirmation: (email: string) => Promise<AuthResult>
  setPassword: (password: string) => Promise<AuthResult>
  deleteAccount: () => Promise<'deleted' | 'not_available' | 'failed'>
}

const off = async (): Promise<AuthResult> => ({ ok: false, problem: 'unknown' })
export const AuthCtx = createContext<AuthApi>({
  status: 'disabled', user: null, recovering: false, expired: false, register: off, login: off, logout: async () => {}, sendReset: off, resendConfirmation: off, setPassword: off, deleteAccount: async () => 'not_available',
})
export const useAuth = () => useContext(AuthCtx)

export function toProblem(e: { name?: string; code?: string; status?: number; message?: string }): AuthProblem {
  switch (e.code) {
    case 'invalid_credentials': return 'invalid'
    case 'email_not_confirmed': return 'unconfirmed'
    case 'user_already_exists':
    case 'email_exists': return 'exists'
    case 'weak_password': return 'weak'
    case 'same_password': return 'same_password'
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit': return 'rate'
    case 'email_address_invalid':
    case 'validation_failed': return 'email'
    case 'otp_expired':
    case 'session_expired':
    case 'session_not_found':
    case 'refresh_token_not_found':
    case 'bad_jwt': return 'expired'
  }
  if (e.name === 'AuthSessionMissingError') return 'expired'
  if (e.name === 'AuthRetryableFetchError' || e.status === 0 || (e.status ?? 0) >= 500) return 'network'
  return e.status === 429 ? 'rate' : 'unknown'
}
