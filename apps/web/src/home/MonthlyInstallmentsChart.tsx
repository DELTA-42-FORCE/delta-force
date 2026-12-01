import { civilMonth, formatCompactMoney, formatMoney } from '../lib/format'
import type { MonthlyInstallments } from './homeApi'

interface MonthlyInstallmentsChartProps {
  months: MonthlyInstallments[]
  asOf: string
  overdueAmountCents: number
}

const PARTS = [
  { key: 'paid_cents', tone: 'paid', label: 'Pagas' },
  { key: 'overdue_cents', tone: 'late', label: 'Em atraso' },
  { key: 'upcoming_cents', tone: 'due', label: 'A vencer' },
] as const

function totalOf(month: MonthlyInstallments): number {
  return month.paid_cents + month.overdue_cents + month.upcoming_cents
}

/** Topo "redondo" do eixo e o passo das linhas de grade (3 ou 4 linhas). */
function niceScale(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 100_000, step: 50_000 }
  const rough = max / 3
  const power = 10 ** Math.floor(Math.log10(rough))
  const step =
    [1, 2, 2.5, 5, 10]
      .map((factor) => factor * power)
      .find((s) => s >= rough) ?? 10 * power
  // Folga acima da coluna mais alta, para o rótulo do valor não bater na legenda.
  return { top: Math.ceil((max * 1.12) / step) * step, step }
}

function describeMonth(month: MonthlyInstallments): string {
  const { long, year } = civilMonth(month.month)
  const parts = PARTS.filter((part) => month[part.key] > 0).map(
    (part) => `${part.label.toLowerCase()} ${formatMoney(month[part.key])}`,
  )
  return `${long} de ${year}: ${parts.length === 0 ? 'nenhuma parcela' : parts.join(', ')}`
}

/**
 * Parcelas por mês de vencimento: três meses para trás, o mês atual e quatro à
 * frente. Cada coluna empilha o que foi pago, o que venceu sem pagamento e o
 * que ainda vai vencer, nas cores de situação do sistema.
 */
export function MonthlyInstallmentsChart({
  months,
  asOf,
  overdueAmountCents,
}: MonthlyInstallmentsChartProps) {
  const currentKey = `${asOf.slice(0, 7)}-01`
  const current = months.find((month) => month.month === currentKey)
  const { top, step } = niceScale(Math.max(0, ...months.map(totalOf)))
  const ticks = Array.from(
    { length: Math.round(top / step) + 1 },
    (_, index) => index * step,
  )
  const empty = months.every((month) => totalOf(month) === 0)
  const currentName = civilMonth(currentKey).long

  const finding =
    current === undefined || totalOf(current) === 0
      ? `Nenhuma parcela em ${currentName}.`
      : `Parcelas de ${currentName}: ${formatMoney(totalOf(current))}${
          current.paid_cents > 0
            ? `, ${formatMoney(current.paid_cents)} já pagos`
            : ''
        }.`
  const overdueNote =
    overdueAmountCents > 0
      ? `${formatMoney(overdueAmountCents)} em atraso esperam pagamento.`
      : 'Nenhuma parcela em atraso.'

  return (
    <section className="card chart-card" aria-labelledby="monthly-title">
      <div className="chart-card__head">
        <div className="chart-card__title">
          <h2 id="monthly-title">Parcelas por mês</h2>
          <p>
            {finding}{' '}
            <span className={overdueAmountCents > 0 ? 'chart-card__alert' : ''}>
              {overdueNote}
            </span>
          </p>
        </div>
      </div>

      <ul className="chart-legend">
        {PARTS.map((part) => (
          <li key={part.tone} className={`chart-key chart-key--${part.tone}`}>
            {part.label}
          </li>
        ))}
      </ul>

      {empty ? (
        <div className="empty-state">
          <strong>Nenhuma parcela neste período.</strong>
          <span>
            As colunas aparecem quando um contrato for cadastrado na pasta de um
            cliente.
          </span>
        </div>
      ) : (
        <div className="monthly-plot">
          <ol className="monthly-plot__axis" aria-hidden="true">
            {ticks.map((tick) => (
              <li key={tick} style={{ bottom: `${(tick / top) * 100}%` }}>
                {formatCompactMoney(tick)}
              </li>
            ))}
          </ol>
          <div className="monthly-plot__area">
            <span className="monthly-plot__grid" aria-hidden="true">
              {ticks.map((tick) => (
                <span key={tick} style={{ bottom: `${(tick / top) * 100}%` }} />
              ))}
            </span>
            <ul
              className="monthly-plot__columns"
              aria-label="Parcelas por mês de vencimento"
            >
              {months.map((month, index) => {
                const total = totalOf(month)
                const isCurrent = month.month === currentKey
                const { short, long, year } = civilMonth(month.month)
                const edge =
                  index < 2
                    ? ' month-col--start'
                    : index > months.length - 3
                      ? ' month-col--end'
                      : ''
                return (
                  <li
                    key={month.month}
                    className={`month-col${isCurrent ? ' month-col--current' : ''}${edge}`}
                    tabIndex={0}
                    aria-label={describeMonth(month)}
                  >
                    <span className="month-col__plot">
                      {total > 0 && (
                        <span
                          className="month-col__value"
                          style={{ bottom: `${(total / top) * 100}%` }}
                          aria-hidden="true"
                        >
                          {formatCompactMoney(total)}
                        </span>
                      )}
                      <span
                        className="month-col__stack"
                        style={{ height: `${(total / top) * 100}%` }}
                        aria-hidden="true"
                      >
                        {PARTS.map(
                          (part) =>
                            month[part.key] > 0 && (
                              <span
                                key={part.tone}
                                className={`month-col__part month-col__part--${part.tone}`}
                                style={{ flexGrow: month[part.key] }}
                              />
                            ),
                        )}
                      </span>
                      <span className="month-col__tip" aria-hidden="true">
                        <strong>
                          {long} de {year}
                        </strong>
                        {total === 0 ? (
                          <span>Nenhuma parcela</span>
                        ) : (
                          PARTS.filter((part) => month[part.key] > 0).map(
                            (part) => (
                              <span
                                key={part.tone}
                                className={`chart-key chart-key--${part.tone}`}
                              >
                                {part.label}: {formatMoney(month[part.key])}
                              </span>
                            ),
                          )
                        )}
                      </span>
                    </span>
                    <span className="month-col__label" aria-hidden="true">
                      {short}
                      {isCurrent && <small>este mês</small>}
                    </span>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      )}

      {!empty && (
        <details className="chart-table">
          <summary>Ver os valores de cada mês</summary>
          <div className="chart-table__scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Mês</th>
                  {PARTS.map((part) => (
                    <th scope="col" key={part.tone}>
                      {part.label}
                    </th>
                  ))}
                  <th scope="col">Total</th>
                </tr>
              </thead>
              <tbody>
                {months.map((month) => {
                  const { long, year } = civilMonth(month.month)
                  return (
                    <tr key={month.month}>
                      <th scope="row">
                        {long} de {year}
                      </th>
                      {PARTS.map((part) => (
                        <td key={part.tone}>{formatMoney(month[part.key])}</td>
                      ))}
                      <td>{formatMoney(totalOf(month))}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  )
}
