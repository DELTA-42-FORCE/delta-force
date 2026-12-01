import { initialsOf } from '../lib/format'

/**
 * Etiqueta da pasta: as iniciais do cliente numa aba manila. Faz o papel que o
 * avatar faz em outros sistemas, mas com o objeto deste: a pasta no arquivo.
 */
export function FolderLabel({ name }: { name: string }) {
  return (
    <span className="folder-label" aria-hidden="true">
      {initialsOf(name)}
    </span>
  )
}
