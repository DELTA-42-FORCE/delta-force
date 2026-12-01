import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'

import type { ClientFolder } from '../clients/clientsApi'
import type {
  ClientContract,
  ContractInstallment,
  CreateContractInput,
} from './contractsApi'
import {
  InstallmentRuler,
  installmentState,
  lateLabel,
} from './InstallmentRuler'

interface ContractsPanelProps {
  folder: ClientFolder
  loadContracts: () => Promise<ClientContract[]>
  createContract: (input: CreateContractInput) => Promise<ClientContract>
  recordPayment: (
    contract: ClientContract,
    installment: ContractInstallment,
    paidOn: string,
  ) => Promise<ClientContract>
  cancelContract: (contract: ClientContract) => Promise<ClientContract>
  onBack?: () => void
  /** Dentro da pasta do cliente: sem cabeçalho próprio nem "Voltar". */
  embedded?: boolean
  /** Avisa quem contém o painel que um contrato mudou (atraso, saldo). */
  onChanged?: () => void
}

const money = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
})

function formatMoney(cents: number): string {
  return money.format(cents / 100)
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC' }).format(
    new Date(`${value}T00:00:00Z`),
  )
}

function today(): string {
  const now = new Date()
  const offset = now.getTimezoneOffset() * 60_000
  return new Date(now.getTime() - offset).toISOString().slice(0, 10)
}

const STATUS_LABELS = {
  active: 'Ativo',
  paid: 'Quitado',
  cancelled: 'Cancelado',
} as const

/** A próxima parcela em aberto, pela ordem do contrato. */
function nextOpenId(contract: ClientContract): string | null {
  const open = contract.installments
    .filter((installment) => installment.paid_on === null)
    .sort((a, b) => a.number - b.number)
  return open[0]?.id ?? null
}

export function ContractsPanel({
  folder,
  loadContracts,
  createContract,
  recordPayment,
  cancelContract,
  onBack,
  embedded = false,
  onChanged,
}: ContractsPanelProps) {
  const [contracts, setContracts] = useState<ClientContract[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadSequence, setLoadSequence] = useState(0)
  const [totalAmount, setTotalAmount] = useState('')
  const [installmentCount, setInstallmentCount] = useState('')
  const [signalPaidOn, setSignalPaidOn] = useState('')
  const [formState, setFormState] = useState<'idle' | 'saving'>('idle')
  const [feedback, setFeedback] = useState<{
    kind: 'error' | 'success'
    message: string
  } | null>(null)
  const [paymentDates, setPaymentDates] = useState<Record<string, string>>({})
  // Parcela fora de ordem só mostra o campo de data depois de um clique, para
  // não registrar o pagamento na linha errada.
  const [expandedPayment, setExpandedPayment] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [cancelConfirmation, setCancelConfirmation] = useState<string | null>(
    null,
  )
  const initialRequestRef = useRef<Promise<ClientContract[]> | null>(null)

  useEffect(() => {
    let active = true
    const request = initialRequestRef.current ?? loadContracts()
    initialRequestRef.current = request
    void request
      .then((items) => {
        if (!active) return
        setContracts(items)
        setState('ready')
      })
      .catch(() => {
        if (active) setState('error')
      })
    return () => {
      active = false
    }
  }, [loadContracts, loadSequence])

  const reload = useCallback(() => {
    initialRequestRef.current = null
    setState('loading')
    setLoadSequence((current) => current + 1)
  }, [])

  function replaceContract(updated: ClientContract) {
    setContracts((current) =>
      current.map((contract) =>
        contract.id === updated.id ? updated : contract,
      ),
    )
    onChanged?.()
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFeedback(null)
    setFormState('saving')
    try {
      const created = await createContract({
        total_amount: totalAmount.replace(',', '.'),
        installment_count: Number(installmentCount),
        signal_paid_on: signalPaidOn,
      })
      setContracts((current) => [created, ...current])
      onChanged?.()
      setTotalAmount('')
      setInstallmentCount('')
      setSignalPaidOn('')
      setFormOpen(false)
      setFeedback({
        kind: 'success',
        message: 'Contrato cadastrado com sucesso.',
      })
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Não foi possível cadastrar o contrato. Revise os dados.',
      })
    } finally {
      setFormState('idle')
    }
  }

  async function handlePayment(
    contract: ClientContract,
    installment: ContractInstallment,
  ) {
    setFeedback(null)
    setUpdatingId(installment.id)
    try {
      const updated = await recordPayment(
        contract,
        installment,
        paymentDates[installment.id] ?? today(),
      )
      replaceContract(updated)
      setExpandedPayment(null)
      setFeedback({ kind: 'success', message: 'Pagamento registrado.' })
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Não foi possível registrar o pagamento.',
      })
    } finally {
      setUpdatingId(null)
    }
  }

  async function handleCancel(contract: ClientContract) {
    setFeedback(null)
    setUpdatingId(contract.id)
    try {
      replaceContract(await cancelContract(contract))
      setCancelConfirmation(null)
      setFeedback({ kind: 'success', message: 'Contrato cancelado.' })
    } catch {
      setFeedback({
        kind: 'error',
        message: 'Não foi possível cancelar o contrato.',
      })
    } finally {
      setUpdatingId(null)
    }
  }

  const hasActiveContract = contracts.some(
    (contract) => contract.status === 'active',
  )

  return (
    <section
      className="contracts-panel"
      aria-labelledby={embedded ? undefined : 'contracts-title'}
      aria-label={embedded ? `Parcelas de ${folder.display_name}` : undefined}
    >
      {!embedded && (
        <div className="clients-page__heading">
          <div>
            <h1 id="contracts-title">{folder.display_name}</h1>
            <p>
              Sinal fixo de R$ 2.000,00 e saldo dividido em parcelas mensais.
            </p>
          </div>
          {onBack !== undefined && (
            <button
              className="secondary-button compact-button"
              type="button"
              onClick={onBack}
            >
              Voltar
            </button>
          )}
        </div>
      )}
      {embedded && (
        <p className="contracts-panel__rule">
          Todo contrato tem sinal fixo de R$ 2.000,00; o saldo é dividido em
          parcelas mensais iguais a partir do mês seguinte ao sinal.
        </p>
      )}

      {hasActiveContract && !formOpen && (
        <div className="documents-panel__toolbar">
          <button
            className="secondary-button compact-button"
            type="button"
            onClick={() => setFormOpen(true)}
          >
            Novo contrato
          </button>
          <span>Este cliente já tem um contrato ativo.</span>
        </div>
      )}

      {(!hasActiveContract || formOpen) && (
        <form
          className="contract-form"
          onSubmit={(event) => void handleCreate(event)}
        >
          <div>
            <label htmlFor="contract-total">Valor total</label>
            <input
              id="contract-total"
              inputMode="decimal"
              placeholder="Ex.: 10000,00"
              required
              value={totalAmount}
              onChange={(event) => setTotalAmount(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="contract-installments">
              Quantidade de parcelas
            </label>
            <input
              id="contract-installments"
              type="number"
              min="1"
              max="600"
              required
              value={installmentCount}
              onChange={(event) => setInstallmentCount(event.target.value)}
            />
          </div>
          <div>
            <label htmlFor="contract-signal-date">
              Data do pagamento do sinal
            </label>
            <input
              id="contract-signal-date"
              type="date"
              max={today()}
              required
              value={signalPaidOn}
              onChange={(event) => setSignalPaidOn(event.target.value)}
            />
          </div>
          <button
            className="primary-button compact-button"
            type="submit"
            disabled={formState === 'saving'}
          >
            {formState === 'saving' ? 'Cadastrando…' : 'Cadastrar contrato'}
          </button>
        </form>
      )}

      {feedback !== null && (
        <p
          className={`feedback feedback--${feedback.kind}`}
          role={feedback.kind === 'error' ? 'alert' : 'status'}
        >
          {feedback.message}
        </p>
      )}

      {state === 'loading' && (
        <div className="activity-state" aria-busy="true">
          <span className="loader" aria-hidden="true" />
          <p>Carregando contratos…</p>
        </div>
      )}
      {state === 'error' && (
        <div className="activity-state">
          <p role="alert">Não foi possível consultar os contratos.</p>
          <button className="secondary-button" type="button" onClick={reload}>
            Tentar novamente
          </button>
        </div>
      )}
      {state === 'ready' && contracts.length === 0 && (
        <div className="activity-state">
          <p>Nenhum contrato cadastrado para este cliente.</p>
        </div>
      )}
      {state === 'ready' && contracts.length > 0 && (
        <div className="contract-list">
          {contracts.map((contract) => (
            <article className="contract-card" key={contract.id}>
              <header>
                <div className="contract-card__total">
                  <strong>{formatMoney(contract.total_amount_cents)}</strong>
                  <small>
                    Sinal de {formatMoney(contract.deposit_amount_cents)} pago
                    em {formatDate(contract.signal_paid_on)} · saldo de{' '}
                    {formatMoney(contract.balance_amount_cents)} em{' '}
                    {contract.installment_count}x
                  </small>
                </div>
                <span
                  className={`contract-status contract-status--${
                    contract.is_overdue ? 'overdue' : contract.status
                  }`}
                >
                  {contract.is_overdue
                    ? 'Em atraso'
                    : STATUS_LABELS[contract.status]}
                </span>
              </header>
              <InstallmentRuler contract={contract} />
              <div className="contract-installments" role="list">
                <div className="contract-installment contract-installment--head">
                  <span>Parcela</span>
                  <span>Vencimento</span>
                  <span>Valor</span>
                  <span>Pagamento</span>
                </div>
                {contract.installments.map((installment) => {
                  const situation = installmentState(contract, installment)
                  return (
                    <div
                      className={`contract-installment contract-installment--${situation}`}
                      role="listitem"
                      key={installment.id}
                    >
                      <span className="contract-installment__number">
                        {installment.number} de {contract.installment_count}
                      </span>
                      <span className="contract-installment__due">
                        {formatDate(installment.due_date)}
                        {situation === 'late' && (
                          <small>{lateLabel(installment.due_date)}</small>
                        )}
                      </span>
                      <span className="contract-installment__amount">
                        {formatMoney(installment.amount_cents)}
                      </span>
                      {installment.paid_on !== null ? (
                        <span className="payment-recorded">
                          Pago em {formatDate(installment.paid_on)}
                        </span>
                      ) : contract.status === 'active' &&
                        installment.id !== nextOpenId(contract) &&
                        expandedPayment !== installment.id ? (
                        <span className="payment-pending">
                          {situation === 'late' ? 'Em atraso' : 'Em aberto'} ·{' '}
                          <button
                            className="text-button"
                            type="button"
                            onClick={() => setExpandedPayment(installment.id)}
                          >
                            Registrar
                          </button>
                        </span>
                      ) : contract.status === 'active' ? (
                        <span className="payment-action">
                          <label>
                            <span className="sr-only">
                              Data do pagamento da parcela {installment.number}
                            </span>
                            <input
                              aria-label={`Pagamento da parcela ${installment.number}`}
                              type="date"
                              min={contract.signal_paid_on}
                              max={today()}
                              value={paymentDates[installment.id] ?? today()}
                              onChange={(event) =>
                                setPaymentDates((current) => ({
                                  ...current,
                                  [installment.id]: event.target.value,
                                }))
                              }
                            />
                          </label>
                          <button
                            className="text-button"
                            type="button"
                            disabled={updatingId !== null}
                            onClick={() =>
                              void handlePayment(contract, installment)
                            }
                          >
                            {updatingId === installment.id
                              ? 'Salvando…'
                              : 'Registrar pagamento'}
                          </button>
                        </span>
                      ) : (
                        <span className="payment-pending">Não paga</span>
                      )}
                    </div>
                  )
                })}
              </div>
              {contract.status === 'active' && (
                <footer>
                  {cancelConfirmation === contract.id ? (
                    <span className="contract-cancel-confirmation">
                      <span>Confirmar cancelamento?</span>
                      <button
                        className="text-button text-button--danger"
                        type="button"
                        disabled={updatingId !== null}
                        onClick={() => void handleCancel(contract)}
                      >
                        Sim, cancelar
                      </button>
                      <button
                        className="text-button"
                        type="button"
                        onClick={() => setCancelConfirmation(null)}
                      >
                        Voltar
                      </button>
                    </span>
                  ) : (
                    <button
                      className="text-button text-button--danger"
                      type="button"
                      onClick={() => setCancelConfirmation(contract.id)}
                    >
                      Cancelar contrato
                    </button>
                  )}
                </footer>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
