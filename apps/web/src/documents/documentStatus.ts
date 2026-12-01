import type { DocumentStatus } from './documentsApi'

// Nomes da situação de um documento, iguais em todas as telas (Início, pasta,
// e-mails). Mudou aqui, mudou em todo lugar.

/** Nome completo, para listas de escolha e legendas. */
export const DOCUMENT_STATUS_LABEL: Record<DocumentStatus, string> = {
  received_regular: 'Recebido em ordem',
  pending: 'Pendente',
  incorrect_incomplete: 'Incorreto ou incompleto',
}

/** Documento sem situação marcada. */
export const NO_STATUS_LABEL = 'Sem acompanhamento'

/** Texto curto do carimbo, que cabe na linha. */
export const DOCUMENT_STATUS_STAMP: Record<DocumentStatus, string> = {
  received_regular: 'Recebido',
  pending: 'Pendente',
  incorrect_incomplete: 'Incorreto',
}
