import { useState, type FormEvent } from 'react'

import { ApiError } from '../lib/apiClient'
import { AuthLayout } from './AuthLayout'
import { useAuth } from './AuthContext'

export function LoginPage({ notice }: { notice?: string | null }) {
  const { login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [capsLock, setCapsLock] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setIsSubmitting(true)
    try {
      await login(email, password)
    } catch (submitError) {
      setError(
        submitError instanceof ApiError && submitError.status === 401
          ? 'E-mail ou senha não conferem. Confira se o Caps Lock está desligado e tente de novo.'
          : 'Não foi possível entrar agora. Tente novamente.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      eyebrow="Acesso do proprietário"
      title="Entrar no Delta Force"
      description="Use o e-mail e a senha criados no primeiro acesso."
    >
      {notice != null && (
        <p className="feedback feedback--warning" role="alert">
          {notice}
        </p>
      )}
      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="email">E-mail</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            autoFocus
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="seu@email.com"
          />
        </div>
        <div className="field">
          <label htmlFor="password">Senha</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            onKeyUp={(event) => setCapsLock(event.getModifierState('CapsLock'))}
            onBlur={() => setCapsLock(false)}
            placeholder="Digite sua senha"
            aria-describedby={capsLock ? 'caps-lock-warning' : undefined}
          />
          {capsLock && (
            <p className="field-warning" id="caps-lock-warning" role="status">
              Caps Lock ligado: as letras estão saindo maiúsculas.
            </p>
          )}
        </div>
        {error !== null && (
          <p className="feedback feedback--error" role="alert">
            {error}
          </p>
        )}
        <button
          className="primary-button"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Entrando…' : 'Entrar'}
        </button>
        <p className="privacy-note">Seu acesso fica só neste computador.</p>
      </form>
    </AuthLayout>
  )
}
