import { useRef, useState, type FormEvent } from 'react'

import { ApiError } from '../lib/apiClient'
import type { ClientFolder } from './clientsApi'

// Rótulos frequentes, só como atalho: nenhum é obrigatório e qualquer outro
// nome de campo continua aceito (pasta digital flexível).
const SUGGESTED_FIELDS = [
  'Telefone',
  'CPF',
  'Data de nascimento',
  'Endereço',
  'Observação',
]

interface ProfileEntry {
  key: string
  value: string
}

interface ClientFolderFormProps {
  mode: 'create' | 'edit'
  embedded?: boolean
  initialFolder?: ClientFolder
  /** Nome já digitado em outra tela (por exemplo, numa busca sem resultado). */
  initialName?: string
  onSubmit: (input: {
    display_name: string
    email: string | null
    profile_data: Record<string, string>
  }) => Promise<void>
  onCancel: () => void
}

function toProfileEntries(
  profileData: Record<string, string> | undefined,
): ProfileEntry[] {
  if (profileData == null) return []
  return Object.entries(profileData).map(([key, value]) => ({ key, value }))
}

export function ClientFolderForm({
  mode,
  embedded = false,
  initialFolder,
  initialName = '',
  onSubmit,
  onCancel,
}: ClientFolderFormProps) {
  const [displayName, setDisplayName] = useState(
    initialFolder?.display_name ?? initialName,
  )
  const [email, setEmail] = useState(initialFolder?.email ?? '')
  const [entries, setEntries] = useState<ProfileEntry[]>(
    toProfileEntries(initialFolder?.profile_data),
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const emailInputRef = useRef<HTMLInputElement>(null)
  const nameInputRef = useRef<HTMLInputElement>(null)
  // Índice do campo recém-criado: o valor dele recebe o foco ao aparecer.
  const [focusIndex, setFocusIndex] = useState<number | null>(null)

  function updateEntry(index: number, field: 'key' | 'value', value: string) {
    setEntries((current) =>
      current.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, [field]: value } : entry,
      ),
    )
  }

  function removeEntry(index: number) {
    setEntries((current) =>
      current.filter((_, entryIndex) => entryIndex !== index),
    )
  }

  function addEntry(key = '') {
    setFocusIndex(entries.length)
    setEntries((current) => [...current, { key, value: '' }])
  }

  const usedKeys = new Set(
    entries.map((entry) => entry.key.trim().toLocaleLowerCase('pt-BR')),
  )
  const suggestions = SUGGESTED_FIELDS.filter(
    (field) => !usedKeys.has(field.toLocaleLowerCase('pt-BR')),
  )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setEmailError(null)
    setNameError(null)
    if (displayName.trim() === '') {
      setNameError('Digite o nome do cliente.')
      nameInputRef.current?.focus()
      return
    }
    if (email.trim() && emailInputRef.current?.validity.typeMismatch) {
      setEmailError(
        'Digite um e-mail completo, como nome@provedor.com.br, ou deixe em branco.',
      )
      emailInputRef.current.focus()
      return
    }
    setIsSubmitting(true)
    try {
      const profileData = Object.fromEntries(
        entries
          .map(({ key, value }) => [key.trim(), value] as const)
          // Campo sem nome ou sem valor não é guardado.
          .filter(([key, value]) => key !== '' && value.trim() !== ''),
      )
      await onSubmit({
        display_name: displayName,
        email: email.trim() || null,
        profile_data: profileData,
      })
    } catch (submitError) {
      if (submitError instanceof ApiError && submitError.status === 422) {
        setError('Verifique o nome, o e-mail e os dados adicionais informados.')
      } else {
        setError('Não foi possível salvar a pasta do cliente. Tente novamente.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form
      className={`client-folder-form${embedded ? ' client-folder-form--embedded' : ''}`}
      onSubmit={handleSubmit}
      noValidate
    >
      <div className="field">
        <label htmlFor="client-display-name">Nome do cliente</label>
        <input
          ref={nameInputRef}
          id="client-display-name"
          required
          minLength={1}
          value={displayName}
          onChange={(event) => {
            setDisplayName(event.target.value)
            if (nameError !== null) setNameError(null)
          }}
          placeholder="Como você identifica este cliente"
          aria-invalid={nameError !== null}
          aria-describedby={
            nameError !== null ? 'client-name-error' : 'client-name-help'
          }
        />
        {nameError !== null ? (
          <p id="client-name-error" className="field-error">
            {nameError}
          </p>
        ) : (
          <small id="client-name-help">
            Só o nome é obrigatório. O resto pode ser preenchido depois.
          </small>
        )}
      </div>

      <div className="field">
        <label htmlFor="client-email">
          E-mail para comunicações (opcional)
        </label>
        <input
          ref={emailInputRef}
          id="client-email"
          type="email"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            if (emailError !== null) setEmailError(null)
          }}
          placeholder="nome@provedor.com.br"
          autoComplete="email"
          aria-invalid={emailError !== null}
          aria-describedby={
            emailError !== null ? 'client-email-error' : undefined
          }
        />
        {emailError !== null && (
          <p id="client-email-error" className="field-error">
            {emailError}
          </p>
        )}
      </div>

      <div className="client-folder-form__profile">
        <div className="client-folder-form__profile-heading">
          <span>Outros dados (opcional)</span>
        </div>
        <div className="chip-row" aria-label="Adicionar dados">
          <span>Adicionar:</span>
          {suggestions.map((field) => (
            <button key={field} type="button" onClick={() => addEntry(field)}>
              + {field}
            </button>
          ))}
          <button type="button" onClick={() => addEntry()}>
            + Outro dado
          </button>
        </div>
        {entries.map((entry, index) => (
          <div className="client-folder-form__profile-row" key={index}>
            <input
              className="profile-key"
              aria-label="Nome do campo"
              value={entry.key}
              onChange={(event) =>
                updateEntry(index, 'key', event.target.value)
              }
              placeholder="Nome do campo"
            />
            <input
              aria-label="Valor do campo"
              autoFocus={index === focusIndex}
              value={entry.value}
              onChange={(event) =>
                updateEntry(index, 'value', event.target.value)
              }
              placeholder="Valor"
            />
            <button
              className="text-button"
              type="button"
              onClick={() => removeEntry(index)}
              aria-label={`Remover ${entry.key.trim() || 'campo'}`}
            >
              Remover
            </button>
          </div>
        ))}
      </div>

      {error !== null && (
        <p className="feedback feedback--error" role="alert">
          {error}
        </p>
      )}

      <div className="client-folder-form__actions">
        <button
          className="secondary-button"
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Cancelar
        </button>
        <button
          className="primary-button"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting
            ? 'Salvando…'
            : mode === 'create'
              ? 'Criar cliente'
              : 'Salvar alterações'}
        </button>
      </div>
    </form>
  )
}
