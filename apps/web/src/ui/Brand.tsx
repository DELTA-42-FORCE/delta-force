// Símbolo provisório: uma pasta com aba. Não é a marca oficial da empresa
// (o logo do protótipo era rascunho); troque aqui quando houver marca real.
export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand${compact ? ' brand--compact' : ''}`}>
      <span className="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="M3.5 7a1.5 1.5 0 0 1 1.5-1.5h4.2l1.8 2H19A1.5 1.5 0 0 1 20.5 9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z" />
          <path d="M3.5 10.5h17" />
        </svg>
      </span>
      <span className="brand-name">Delta Force</span>
    </div>
  )
}
