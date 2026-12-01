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

/** Parcelas de um mês de vencimento ("month" é o dia 1), pela situação de hoje. */
export interface MonthlyInstallments {
  month: string
  paid_cents: number
  overdue_cents: number
  upcoming_cents: number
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
  clients_new_this_month: number
  overdue_clients: number
  documents_received: number
  documents_untracked: number
  contracted_amount_cents: number
  received_amount_cents: number
  attention: AttentionClient[]
  upcoming_installments: UpcomingInstallment[]
  recent_clients: RecentClient[]
  monthly_installments: MonthlyInstallments[]
}

type AuthenticatedGet = <T>(path: string) => Promise<T>

// Um serviço local de versão anterior não manda os números dos gráficos; a
// tela continua de pé, com os gráficos no estado vazio.
const CHART_DEFAULTS = {
  clients_new_this_month: 0,
  overdue_clients: 0,
  documents_received: 0,
  documents_untracked: 0,
  contracted_amount_cents: 0,
  received_amount_cents: 0,
  monthly_installments: [],
} satisfies Partial<Overview>

export async function loadOverview(
  authenticatedGet: AuthenticatedGet,
): Promise<Overview> {
  const overview = await authenticatedGet<Overview>('/overview')
  return { ...CHART_DEFAULTS, ...overview }
}
