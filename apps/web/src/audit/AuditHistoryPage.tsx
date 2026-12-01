import { useCallback, useEffect, useRef, useState } from 'react'

import { AUDIT_ACTION_GROUPS } from './auditApi'
import type {
  AuditActionFilter,
  AuditCursor,
  AuditEvent,
  AuditEventPage,
  AuditFilters,
  AuditResultFilter,
} from './auditApi'
import { AuditEventList } from './AuditEventList'

interface AuditHistoryPageProps {
  loadPage: (
    cursor: AuditCursor | null,
    filters: AuditFilters,
  ) => Promise<AuditEventPage>
  onBack: () => void
}

const RESULT_FILTER_OPTIONS: ReadonlyArray<
  readonly [AuditResultFilter, string]
> = [
  ['success', 'Concluídas'],
  ['denied', 'Negadas'],
  ['failure', 'Falhas'],
]

/** Sem tipo escolhido, "só o que mudou" vale até a pessoa pedir as consultas. */
function filtersFor(
  action: AuditActionFilter | null,
  result: AuditResultFilter | null,
  showReads: boolean,
): AuditFilters {
  return action === null && !showReads
    ? { action, result, changesOnly: true }
    : { action, result }
}

export function AuditHistoryPage({ loadPage, onBack }: AuditHistoryPageProps) {
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [nextCursor, setNextCursor] = useState<AuditCursor | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [moreState, setMoreState] = useState<'idle' | 'loading' | 'error'>(
    'idle',
  )
  const [actionFilter, setActionFilter] = useState<AuditActionFilter | null>(
    null,
  )
  const [resultFilter, setResultFilter] = useState<AuditResultFilter | null>(
    null,
  )
  // Por padrão, só o que mudou; consultas (abrir pasta, entrar) ficam a um
  // clique, para quem quiser conferir quem abriu o quê.
  const [showReads, setShowReads] = useState(false)
  const [loadSequence, setLoadSequence] = useState(0)
  const initialRequestRef = useRef<{
    key: string
    request: Promise<AuditEventPage>
  } | null>(null)

  useEffect(() => {
    let active = true
    const requestKey = `${actionFilter ?? 'all'}:${resultFilter ?? 'all'}:${showReads}:${loadSequence}`
    const cachedRequest = initialRequestRef.current
    const request =
      cachedRequest?.key === requestKey
        ? cachedRequest.request
        : loadPage(null, filtersFor(actionFilter, resultFilter, showReads))
    initialRequestRef.current = { key: requestKey, request }

    void request
      .then((page) => {
        if (!active) return
        setEvents(page.items)
        setNextCursor(page.nextCursor)
        setState('ready')
      })
      .catch(() => {
        if (active) setState('error')
      })

    return () => {
      active = false
    }
  }, [actionFilter, loadPage, loadSequence, resultFilter, showReads])

  const retryInitial = useCallback(() => {
    initialRequestRef.current = null
    setState('loading')
    setLoadSequence((current) => current + 1)
  }, [])

  const resetForFilter = useCallback(() => {
    initialRequestRef.current = null
    setEvents([])
    setNextCursor(null)
    setMoreState('idle')
    setState('loading')
  }, [])

  const changeActionFilter = useCallback(
    (value: string) => {
      resetForFilter()
      setActionFilter(value === '' ? null : (value as AuditActionFilter))
    },
    [resetForFilter],
  )

  const changeResultFilter = useCallback(
    (value: string) => {
      resetForFilter()
      setResultFilter(value === '' ? null : (value as AuditResultFilter))
    },
    [resetForFilter],
  )

  const loadMore = useCallback(async () => {
    if (nextCursor === null || moreState === 'loading') return
    setMoreState('loading')
    try {
      const page = await loadPage(
        nextCursor,
        filtersFor(actionFilter, resultFilter, showReads),
      )
      setEvents((current) => [...current, ...page.items])
      setNextCursor(page.nextCursor)
      setMoreState('idle')
    } catch {
      setMoreState('error')
    }
  }, [actionFilter, loadPage, moreState, nextCursor, resultFilter, showReads])

  return (
    <section className="audit-page" aria-labelledby="audit-history-title">
      <div className="audit-page__heading">
        <div>
          <h1 id="audit-history-title">Histórico</h1>
          <p>
            O que foi criado, alterado ou enviado no Delta Force, com data e
            hora. O registro não pode ser apagado.
          </p>
        </div>
        <button
          className="secondary-button compact-button"
          type="button"
          onClick={onBack}
        >
          Voltar ao início
        </button>
      </div>

      <div className="audit-filters" aria-label="Filtros do histórico">
        <label>
          Tipo de ação
          <select
            value={actionFilter ?? ''}
            onChange={(event) => changeActionFilter(event.target.value)}
          >
            <option value="">Todas as ações</option>
            {AUDIT_ACTION_GROUPS.map((group) => (
              <optgroup label={group.label} key={group.label}>
                {group.actions.map(([value, , filterLabel]) => (
                  <option value={value} key={value}>
                    {filterLabel}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="audit-filters__check">
          <input
            type="checkbox"
            checked={showReads}
            onChange={(event) => {
              resetForFilter()
              setShowReads(event.target.checked)
            }}
          />
          Mostrar também as consultas (pastas abertas, entradas)
        </label>
        <label>
          Resultado
          <select
            value={resultFilter ?? ''}
            onChange={(event) => changeResultFilter(event.target.value)}
          >
            <option value="">Todos os resultados</option>
            {RESULT_FILTER_OPTIONS.map(([value, label]) => (
              <option value={value} key={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="activity-card" aria-live="polite">
        {state === 'loading' && (
          <div className="activity-state" aria-busy="true">
            <span className="loader" aria-hidden="true" />
            <p>Carregando histórico…</p>
          </div>
        )}

        {state === 'error' && (
          <div className="activity-state">
            <p role="alert">Não foi possível consultar o histórico agora.</p>
            <button
              className="secondary-button"
              type="button"
              onClick={retryInitial}
            >
              Tentar novamente
            </button>
          </div>
        )}

        {state === 'ready' && events.length === 0 && (
          <div className="activity-state">
            <span className="activity-state__icon" aria-hidden="true">
              ✓
            </span>
            <p>Nenhuma atividade registrada ainda.</p>
          </div>
        )}

        {state === 'ready' && events.length > 0 && (
          <>
            <AuditEventList events={events} />
            {(nextCursor !== null || moreState === 'error') && (
              <div className="audit-page__more">
                {moreState === 'error' && (
                  <p role="alert">
                    Não foi possível carregar os registros anteriores.
                  </p>
                )}
                <button
                  className="secondary-button"
                  type="button"
                  disabled={moreState === 'loading'}
                  onClick={() => void loadMore()}
                >
                  {moreState === 'loading'
                    ? 'Carregando…'
                    : moreState === 'error'
                      ? 'Tentar carregar novamente'
                      : 'Carregar mais'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
