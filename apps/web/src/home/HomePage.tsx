import { useCallback, useEffect, useState, type ReactNode } from 'react'

import {
  civilLeaf,
  formatCivilDayMonth,
  formatLocalDate,
  formatMoney,
  greetingFor,
  plural,
} from '../lib/format'
import { FolderLabel } from '../ui/FolderLabel'
import { Icon } from '../ui/Icon'
import { Meter } from '../ui/Meter'
import { DocumentsMix } from './DocumentsMix'
import type { AttentionClient, Overview } from './homeApi'
import { MonthlyInstallmentsChart } from './MonthlyInstallmentsChart'

interface HomePageProps {
  loadOverview: () => Promise<Overview>
  onOpenClient: (clientId: string, displayName: string) => void
  onOpenClients: () => void
  onNewClient: () => void
  activity: ReactNode
  /** Nome de quem usa, para a saudação do topo. */
  ownerName?: string
}

/** Valor em reais com o "R$" menor, para os números grandes. */
function MoneyFigure({ cents }: { cents: number }) {
  const text = formatMoney(cents)
  const match = /^R\$\s?(.*)$/u.exec(text)
  if (match === null) return <>{text}</>
  // O espaço fica dentro do "R$" menor, para o texto lido ser o mesmo valor.
  return (
    <>
      <span className="figure-currency">{'R$\u00a0'}</span>
      {match[1]}
    </>
  )
}

const UNIT_LIMIT = 12

/** Uma casinha por parcela atrasada, como na régua da pasta; o resto vira "+N". */
function UnitBlocks({ count }: { count: number }) {
  if (count <= 0) return null
  const shown = Math.min(count, UNIT_LIMIT)
  return (
    <span className="unit-blocks" aria-hidden="true">
      {Array.from({ length: shown }, (_, index) => (
        <span key={index} className="unit-blocks__cell" />
      ))}
      {count > shown && (
        <span className="unit-blocks__more">+{count - shown}</span>
      )}
    </span>
  )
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
  // Os dois tipos de documento juntos numa frase só, para a linha não crescer.
  if (item.incorrect_documents > 0 && item.pending_documents > 0) {
    parts.push(
      `documentos: ${plural(item.incorrect_documents, 'incorreto', 'incorretos')}, ${plural(item.pending_documents, 'pendente', 'pendentes')}`,
    )
  } else if (item.incorrect_documents > 0) {
    parts.push(
      plural(
        item.incorrect_documents,
        'documento incorreto',
        'documentos incorretos',
      ),
    )
  } else if (item.pending_documents > 0) {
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
  ownerName,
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
  const upcomingCents =
    overview === null
      ? 0
      : Math.max(
          0,
          overview.receivable_amount_cents - overview.overdue_amount_cents,
        )

  return (
    <section className="home-page" aria-labelledby="home-title">
      <header className="page-head">
        <div>
          <h1 id="home-title">Início</h1>
          <p>
            {ownerName === undefined || ownerName.trim() === ''
              ? `${greetingFor()}.`
              : `${greetingFor()}, ${ownerName.trim().split(/\s+/)[0]}.`}
          </p>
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
              <span className="home-figure__label">
                <span
                  className="figure-chip figure-chip--due"
                  aria-hidden="true"
                >
                  <Icon name="clients" size={16} />
                </span>
                Clientes
              </span>
              <span className="home-figure__value">
                {overview.clients_total.toLocaleString('pt-BR')}
              </span>
              <span className="home-figure__note">
                {overview.clients_new_this_month > 0 ? (
                  <span className="figure-delta">
                    +
                    {plural(
                      overview.clients_new_this_month,
                      'novo este mês',
                      'novos este mês',
                    )}
                  </span>
                ) : (
                  'nenhum novo este mês'
                )}
              </span>
            </button>
            <div className="home-figure">
              <span className="home-figure__label">
                <span
                  className="figure-chip figure-chip--pending"
                  aria-hidden="true"
                >
                  <Icon name="document" size={16} />
                </span>
                Documentos a resolver
              </span>
              <span className="home-figure__value">
                {documentsToSolve.toLocaleString('pt-BR')}
              </span>
              <Meter
                parts={[
                  { tone: 'warn', value: overview.documents_pending },
                  { tone: 'bad', value: overview.documents_incorrect },
                ]}
              />
              {documentsToSolve === 0 ? (
                <span className="home-figure__note">
                  nenhum pendente ou incorreto
                </span>
              ) : (
                <span className="home-figure__note meter-keys">
                  <span className="meter-key meter-key--warn">
                    {plural(
                      overview.documents_pending,
                      'pendente',
                      'pendentes',
                    )}
                  </span>
                  <span className="meter-key meter-key--bad">
                    {plural(
                      overview.documents_incorrect,
                      'incorreto',
                      'incorretos',
                    )}
                  </span>
                </span>
              )}
            </div>
            <div
              className={`home-figure${overview.overdue_installments > 0 ? ' home-figure--alert' : ''}`}
            >
              <span className="home-figure__label">
                <span
                  className="figure-chip figure-chip--late"
                  aria-hidden="true"
                >
                  <Icon name="alert" size={16} />
                </span>
                Parcelas em atraso
              </span>
              <span className="home-figure__value">
                {overview.overdue_installments.toLocaleString('pt-BR')}
              </span>
              <UnitBlocks count={overview.overdue_installments} />
              <span className="home-figure__note">
                {overview.overdue_installments === 0
                  ? 'tudo em dia'
                  : `${formatMoney(overview.overdue_amount_cents)} de ${plural(overview.overdue_clients, 'cliente', 'clientes')}`}
              </span>
            </div>
            <div className="home-figure home-figure--money">
              <span className="home-figure__label">
                <span
                  className="figure-chip figure-chip--paid"
                  aria-hidden="true"
                >
                  <Icon name="money" size={16} />
                </span>
                A receber
              </span>
              <span className="home-figure__value">
                <MoneyFigure cents={overview.receivable_amount_cents} />
              </span>
              {overview.contracted_amount_cents > 0 ? (
                <>
                  {/* O contrato inteiro numa barra: o que entrou, o que
                      venceu sem pagamento e o que ainda vai vencer. */}
                  <Meter
                    parts={[
                      { tone: 'ok', value: overview.received_amount_cents },
                      { tone: 'bad', value: overview.overdue_amount_cents },
                      { tone: 'due', value: upcomingCents },
                    ]}
                  />
                  <span className="home-figure__note meter-keys meter-keys--stack">
                    <span className="meter-key meter-key--ok">
                      {formatMoney(overview.received_amount_cents)} recebidos
                    </span>
                    {overview.overdue_amount_cents > 0 && (
                      <span className="meter-key meter-key--bad">
                        {formatMoney(overview.overdue_amount_cents)} vencidos
                      </span>
                    )}
                    <span className="meter-key meter-key--due">
                      {formatMoney(upcomingCents)} a vencer
                    </span>
                  </span>
                </>
              ) : (
                <span className="home-figure__note">nenhum contrato ativo</span>
              )}
            </div>
          </div>

          <div className="home-charts">
            <MonthlyInstallmentsChart
              months={overview.monthly_installments}
              asOf={overview.as_of}
              overdueAmountCents={overview.overdue_amount_cents}
            />
            <DocumentsMix
              received={overview.documents_received}
              pending={overview.documents_pending}
              incorrect={overview.documents_incorrect}
              untracked={overview.documents_untracked}
              onOpenClients={onOpenClients}
            />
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
                          <FolderLabel name={item.display_name} />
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
                        <time className="leaf" dateTime={item.due_date}>
                          <span className="leaf__month">
                            {civilLeaf(item.due_date).month}
                          </span>
                          <span className="leaf__day">
                            {civilLeaf(item.due_date).day}
                          </span>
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
