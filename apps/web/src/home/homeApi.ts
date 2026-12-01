// Contrato de GET /overview: números do dia e listas da tela Início.

export interface AttentionClient {
  client_id: string
  display_name: string
  overdue_installments: number
  oldest_overdue_due_date: string | null
  pending_documents: number
  incorrect_documents: number
  overdue_amount_cents: number
}

export interface UpcomingInstallment {
  client_id: string
  display_name: string
  contract_id: string
  installment_id: string
  number: number
  installment_count: number
  due_date: string
  amount_cents: number
}

export interface RecentClient {
  client_id: string
  display_name: string
  updated_at: string
}

export interface Overview {
  as_of: string
  clients_total: number
  documents_total: number
  documents_pending: number
  documents_incorrect: number
  contracts_active: number
  overdue_installments: number
  overdue_amount_cents: number
  receivable_amount_cents: number
  attention: AttentionClient[]
  upcoming_installments: UpcomingInstallment[]
  recent_clients: RecentClient[]
}

type AuthenticatedGet = <T>(path: string) => Promise<T>

export function loadOverview(authenticatedGet: AuthenticatedGet) {
  return authenticatedGet<Overview>('/overview')
}
