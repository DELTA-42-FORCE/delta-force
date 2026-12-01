import { useCallback, useEffect, useState, type ReactNode } from 'react'

import {
  formatCivilDayMonth,
  formatLocalDate,
  formatLongToday,
  formatMoney,
  plural,
} from '../lib/format'
import { Icon } from '../ui/Icon'
import type { AttentionClient, Overview } from './homeApi'

interface HomePageProps {
  loadOverview: () => Promise<Overview>
  onOpenClient: (clientId: string, displayName: string) => void
  onOpenClients: () => void
  onNewClient: () => void
  activity: ReactNode
}

function attentionDetail(item: AttentionClient): string {
  const parts: string[] = []
  if (item.overdue_installments > 0) {
    const since =
      item.oldest_overdue_due_date === null
        ? ''
        : ` desde ${formatCivilDayMonth(item.oldest_overdue_due_date)}`
    parts.push(
      `${plural(item.overdue_installments, 'parcela vencida', 'parcelas vencidas')}${since}`,
    )
  }
  if (item.incorrect_documents > 0) {
    parts.push(
      plural(
        item.incorrect_documents,
        'documento incorreto',
        'documentos incorretos',
      ),
    )
  }
  if (item.pending_documents > 0) {
    parts.push(
      plural(
        item.pending_documents,
        'documento pendente',
        'documentos pendentes',
      ),
    )
  }
  return parts.join(' · ')
}

function AttentionAmount({ item }: { item: AttentionClient }) {
  if (!(item.overdue_amount_cents > 0)) return null
  return (
    <span className="attention-row__amount">
      {formatMoney(item.overdue_amount_cents)}
    </span>
  )
}

function attentionStamp(item: AttentionClient) {
  if (item.overdue_installments > 0) {
    return <span className="stamp stamp--bad">Em atraso</span>
  }
  if (item.incorrect_documents > 0) {
    return <span className="stamp stamp--bad">Incorreto</span>
  }
  return <span className="stamp stamp--warn">Pendente</span>
}

export function HomePage({
  loadOverview,
  onOpenClient,
  onOpenClients,
  onNewClient,
  activity,
}: HomePageProps) {
  const [overview, setOverview] = useState<Overview | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    loadOverview()
      .then((value) => {
        if (!active) return
        setOverview(value)
        setState('ready')
      })
      .catch(() => {
        if (active) setState('error')
      })
    return () => {
      active = false
    }
  }, [loadOverview, attempt])

  const retry = useCallback(() => {
    setState('loading')
    setAttempt((current) => current + 1)
  }, [])

  const documentsToSolve =
    overview === null
      ? 0
      : overview.documents_pending + overview.documents_incorrect

  return (
    <section className="home-page" aria-labelledby="home-title">
      <header className="page-head">
        <div>
          <h1 id="home-title">Início</h1>
          <p>{formatLongToday()}</p>
        </div>
        <div className="page-head__actions">
          <button
            className="primary-button"
            type="button"
            onClick={onNewClient}
          >
            <Icon name="plus" size={16} />
            Novo cliente
          </button>
        </div>
      </header>

      {state === 'loading' && (
        <div className="card activity-state" aria-busy="true">
          <span className="loader" aria-hidden="true" />
          <p>Somando clientes, documentos e parcelas…</p>
        </div>
      )}

      {state === 'error' && (
        <div className="card activity-state">
          <p role="alert">
            Não foi possível montar o resumo agora. Os dados continuam salvos
            neste computador.
          </p>
          <button className="secondary-button" type="button" onClick={retry}>
            Tentar novamente
          </button>
        </div>
      )}

      {state === 'ready' && overview !== null && (
        <>
          <div className="home-figures" aria-label="Números de hoje">
            <button
              className="home-figure"
              type="button"
              onClick={onOpenClients}
            >
              <span className="home-figure__label">Clientes</span>
              <span className="home-figure__value">
                {overview.clients_total.toLocaleString('pt-BR')}
              </span>
              <span className="home-figure__note">pastas neste computador</span>
            </button>
            <div className="home-figure">
              <span className="home-figure__label">Documentos a resolver</span>
              <span className="home-figure__value">
                {documentsToSolve.toLocaleString('pt-BR')}
              </span>
              <span className="home-figure__note">
                {documentsToSolve === 0
                  ? 'nenhum pendente ou incorreto'
                  : `${plural(overview.documents_pending, 'pendente', 'pendentes')} · ${plural(overview.documents_incorrect, 'incorreto', 'incorretos')}`}
              </span>
            </div>
            <div
              className={`home-figure${overview.overdue_installments > 0 ? ' home-figure--alert' : ''}`}
            >
              <span className="home-figure__label">Parcelas em atraso</span>
              <span className="home-figure__value">
                {overview.overdue_installments.toLocaleString('pt-BR')}
              </span>
              <span className="home-figure__note">
                {overview.overdue_installments === 0
                  ? 'tudo em dia'
                  : `${formatMoney(overview.overdue_amount_cents)} vencidos`}
              </span>
            </div>
            <div className="home-figure">
              <span className="home-figure__label">A receber</span>
              <span className="home-figure__value">
                {formatMoney(overview.receivable_amount_cents)}
              </span>
              <span className="home-figure__note">
                {overview.contracts_active === 0
                  ? 'nenhum contrato ativo'
                  : overview.overdue_amount_cents > 0
                    ? `inclui ${formatMoney(overview.overdue_amount_cents)} vencidos`
                    : `em ${plural(overview.contracts_active, 'contrato ativo', 'contratos ativos')}`}
              </span>
            </div>
          </div>

          <div className="home-grid">
            <div>
              <section className="card" aria-labelledby="attention-title">
                <div className="card__head">
                  <h2 id="attention-title">Pedem atenção</h2>
                  {overview.attention.length > 0 && (
                    <small>parcelas vencidas primeiro</small>
                  )}
                </div>
                {overview.attention.length === 0 ? (
                  <div className="empty-state">
                    <strong>Nada pedindo atenção agora.</strong>
                    <span>
                      Nenhuma parcela vencida nem documento marcado como
                      pendente ou incorreto.
                    </span>
                  </div>
                ) : (
                  <ul className="attention-list">
                    {overview.attention.map((item) => (
                      <li key={item.client_id}>
                        <button
                          className="attention-row"
                          type="button"
                          onClick={() =>
                            onOpenClient(item.client_id, item.display_name)
                          }
                        >
                          <span className="attention-row__name">
                            <strong>{item.display_name}</strong>
                            <small>{attentionDetail(item)}</small>
                          </span>
                          <span className="attention-row__marks">
                            <AttentionAmount item={item} />
                            {attentionStamp(item)}
                          </span>
                          <Icon
                            name="chevron"
                            size={16}
                            className="attention-row__go"
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {activity}
            </div>

            <div>
              <section className="card" aria-labelledby="due-title">
                <div className="card__head">
                  <h2 id="due-title">Vencem nos próximos 30 dias</h2>
                </div>
                {overview.upcoming_installments.length === 0 ? (
                  <p className="card__foot">
                    Nenhuma parcela em aberto vence nos próximos 30 dias.
                  </p>
                ) : (
                  <ul className="due-list ruled-list">
                    {overview.upcoming_installments.map((item) => (
                      <li key={item.installment_id}>
                        <time dateTime={item.due_date}>
                          {formatCivilDayMonth(item.due_date)}
                        </time>
                        <button
                          className="due-list__who"
                          type="button"
                          onClick={() =>
                            onOpenClient(item.client_id, item.display_name)
                          }
                        >
                          <span>{item.display_name}</span>
                          <small>
                            parcela {item.number} de {item.installment_count}
                          </small>
                        </button>
                        <span className="amount">
                          {formatMoney(item.amount_cents)}
                        </span>
                        <Icon
                          name="chevron"
                          size={15}
                          className="due-list__go"
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="card" aria-labelledby="recent-title">
                <div className="card__head">
                  <h2 id="recent-title">Atualizadas por último</h2>
                  <button
                    className="text-button"
                    type="button"
                    onClick={onOpenClients}
                  >
                    Todos os clientes
                  </button>
                </div>
                {overview.recent_clients.length === 0 ? (
                  <div className="empty-state">
                    <strong>Nenhuma pasta ainda.</strong>
                    <span>Comece cadastrando o primeiro cliente.</span>
                    <button
                      className="secondary-button compact-button"
                      type="button"
                      onClick={onNewClient}
                    >
                      Novo cliente
                    </button>
                  </div>
                ) : (
                  <ul className="recent-list ruled-list">
                    {overview.recent_clients.map((item) => (
                      <li key={item.client_id}>
                        <button
                          className="recent-list__item"
                          type="button"
                          onClick={() =>
                            onOpenClient(item.client_id, item.display_name)
                          }
                        >
                          <Icon name="folder" size={16} />
                          <span>{item.display_name}</span>
                          <time dateTime={item.updated_at}>
                            {formatLocalDate(item.updated_at)}
                          </time>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
