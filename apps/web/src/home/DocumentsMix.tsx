import { formatPercent, plural } from '../lib/format'

interface DocumentsMixProps {
  received: number
  pending: number
  incorrect: number
  untracked: number
  onOpenClients: () => void
}

/**
 * Situação de todos os documentos guardados numa barra só: cada parte é um
 * bloco do tamanho da sua fatia, com a porcentagem dentro quando cabe.
 */
export function DocumentsMix({
  received,
  pending,
  incorrect,
  untracked,
  onOpenClients,
}: DocumentsMixProps) {
  const parts: {
    tone: string
    label: string
    hint?: string
    value: number
  }[] = [
    { tone: 'paid', label: 'Recebidos em ordem', value: received },
    { tone: 'pending', label: 'Pendentes', value: pending },
    { tone: 'late', label: 'Incorretos ou incompletos', value: incorrect },
    {
      tone: 'none',
      label: 'Sem acompanhamento',
      hint: 'nenhuma situação marcada',
      value: untracked,
    },
  ]
  const total = parts.reduce((sum, part) => sum + part.value, 0)
  const toSolve = pending + incorrect

  return (
    <section className="card mix-card" aria-labelledby="docs-mix-title">
      <div className="card__head">
        <h2 id="docs-mix-title">Situação dos documentos</h2>
        <button className="text-button" type="button" onClick={onOpenClients}>
          Ver clientes
        </button>
      </div>
      {total === 0 ? (
        <div className="empty-state">
          <strong>Nenhum documento guardado ainda.</strong>
          <span>Os documentos anexados nas pastas aparecem aqui.</span>
        </div>
      ) : (
        <>
          <p className="mix-card__total">
            <strong>{total.toLocaleString('pt-BR')}</strong>{' '}
            {total === 1 ? 'documento guardado' : 'documentos guardados'}
          </p>
          <p className="mix-card__finding">
            {toSolve === 0
              ? 'Nenhum documento pede correção.'
              : `${plural(toSolve, 'documento pede', 'documentos pedem')} atenção: ${[
                  pending > 0 && plural(pending, 'pendente', 'pendentes'),
                  incorrect > 0 && plural(incorrect, 'incorreto', 'incorretos'),
                ]
                  .filter(Boolean)
                  .join(' e ')}.`}
          </p>
          <div
            className="mix-bar"
            role="img"
            aria-label={parts
              .filter((part) => part.value > 0)
              .map(
                (part) =>
                  `${part.label}: ${part.value} (${formatPercent(part.value / total)})`,
              )
              .join('; ')}
          >
            {parts
              .filter((part) => part.value > 0)
              .map((part) => (
                <span
                  key={part.tone}
                  className={`mix-bar__part mix-bar__part--${part.tone}`}
                  style={{ flexGrow: part.value }}
                />
              ))}
          </div>
          <ul className="mix-legend">
            {parts.map((part) => (
              <li
                key={part.tone}
                className={`chart-key chart-key--${part.tone}`}
              >
                <span>
                  {part.label}
                  {part.hint !== undefined && <small> ({part.hint})</small>}
                </span>
                <strong>{part.value.toLocaleString('pt-BR')}</strong>
                <small className="mix-legend__share">
                  {formatPercent(part.value / total)}
                </small>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
