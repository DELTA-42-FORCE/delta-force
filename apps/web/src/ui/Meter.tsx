/**
 * Régua de proporção: partes lado a lado, cada uma com o peso do seu valor.
 * A parte "open" é hachurada a lápis, como o que ainda não aconteceu.
 * É só desenho: o número e o texto ao lado dizem o mesmo para leitor de tela.
 */
export type MeterTone = 'ok' | 'warn' | 'bad' | 'ink' | 'due' | 'open'

export function Meter({
  parts,
}: {
  parts: { tone: MeterTone; value: number }[]
}) {
  const visible = parts.filter((part) => part.value > 0)
  if (visible.length === 0) return null
  return (
    <span className="meter" aria-hidden="true">
      {visible.map((part, index) => (
        <span
          key={`${part.tone}-${index}`}
          className={`meter__part meter__part--${part.tone}`}
          style={{ flexGrow: part.value }}
        />
      ))}
    </span>
  )
}
