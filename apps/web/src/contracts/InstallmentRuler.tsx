import {
  civilDaysBetween,
  formatMoney,
  localCivilToday,
  plural,
} from '../lib/format'
import type { ClientContract, ContractInstallment } from './contractsApi'

export type InstallmentState = 'paid' | 'late' | 'open'

/**
 * Situação de uma parcela para desenho. "Em atraso" só aparece quando o
 * servidor já marcou o contrato como atrasado; a tela apenas aponta quais
 * casas estão vencidas, sem decidir sozinha que há atraso.
 */
export function installmentState(
  contract: ClientContract,
  installment: ContractInstallment,
  today: string = localCivilToday(),
): InstallmentState {
  if (installment.paid_on !== null) return 'paid'
  if (
    contract.is_overdue &&
    contract.status === 'active' &&
    installment.due_date < today
  ) {
    return 'late'
  }
  return 'open'
}

/** "15 dias de atraso", para a linha da parcela vencida. */
export function lateLabel(dueDate: string, today = localCivilToday()): string {
  const days = civilDaysBetween(dueDate, today)
  return days <= 1 ? '1 dia de atraso' : `${days} dias de atraso`
}

/**
 * Régua de parcelas: o sinal e uma casa por parcela, na ordem do contrato.
 * Paga é tinta cheia, vencida é vermelha e a vencer fica hachurada a lápis.
 */
export function InstallmentRuler({
  contract,
  showSum = true,
}: {
  contract: ClientContract
  showSum?: boolean
}) {
  const today = localCivilToday()
  const ordered = [...contract.installments].sort((a, b) => a.number - b.number)
  const states = ordered.map((item) => installmentState(contract, item, today))
  const paidCount = states.filter((state) => state === 'paid').length
  const lateCount = states.filter((state) => state === 'late').length
  const openCount = states.length - paidCount - lateCount
  const receivedCents =
    contract.deposit_amount_cents +
    ordered
      .filter((item) => item.paid_on !== null)
      .reduce((sum, item) => sum + item.amount_cents, 0)
  const cancelled = contract.status === 'cancelled'

  return (
    <div className={`ruler${cancelled ? ' ruler--cancelled' : ''}`}>
      {showSum && (
        <p className="ruler__sum">
          <strong>{formatMoney(receivedCents)}</strong>
          <span>
            {' '}
            recebidos
            {!cancelled &&
              ` · ${formatMoney(Math.max(0, contract.total_amount_cents - receivedCents))} a receber`}
          </span>
        </p>
      )}
      <ol
        className={`ruler__track${ordered.length > 12 ? ' ruler__track--dense' : ''}`}
        aria-hidden="true"
      >
        <li className="ruler__cell ruler__cell--signal">Sinal</li>
        {ordered.map((item, index) => (
          <li
            key={item.id}
            className={`ruler__cell ruler__cell--${states[index]}`}
          >
            {item.number}
          </li>
        ))}
      </ol>
      <ul className="ruler__legend">
        <li className="ruler__key ruler__key--paid">
          {`Sinal de ${formatMoney(contract.deposit_amount_cents)} pago · ${
            paidCount === 0
              ? 'nenhuma parcela paga'
              : plural(paidCount, 'parcela paga', 'parcelas pagas')
          }`}
        </li>
        {lateCount > 0 && (
          <li className="ruler__key ruler__key--late">
            {plural(lateCount, 'em atraso', 'em atraso')}
          </li>
        )}
        {openCount > 0 && (
          <li className="ruler__key ruler__key--open">
            {cancelled
              ? plural(openCount, 'não paga', 'não pagas')
              : plural(openCount, 'a vencer', 'a vencer')}
          </li>
        )}
      </ul>
    </div>
  )
}
