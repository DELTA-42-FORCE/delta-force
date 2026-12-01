export interface AuditEvent {
  occurred_at: string
  action: string
  result: string
}

export interface AuditCursor {
  occurred_at: string
  id: string
}

// Catálogo único das ações auditadas (espelha AuditAction da API): o nome de
// cada evento na lista e o rótulo do filtro, agrupados por assunto.
export const AUDIT_ACTION_GROUPS = [
  {
    label: 'Clientes',
    actions: [
      ['client_folder.created', 'Pasta de cliente criada', 'Pastas criadas'],
      ['client_folder.viewed', 'Pastas consultadas', 'Consultas a pastas'],
      ['client_folder.updated', 'Dados da pasta alterados', 'Pastas alteradas'],
      [
        'client_folder.profile_exported',
        'Ficha cadastral gerada',
        'Fichas geradas',
      ],
    ],
  },
  {
    label: 'Documentos',
    actions: [
      ['document.stored', 'Documento anexado', 'Documentos anexados'],
      ['document.viewed', 'Documentos consultados', 'Consultas a documentos'],
      [
        'document.exported',
        'Cópia de documento exportada',
        'Cópias exportadas',
      ],
      [
        'document.status_updated',
        'Situação de documento alterada',
        'Situações alteradas',
      ],
      [
        'legacy_import.completed',
        'Importação de arquivos concluída',
        'Importações',
      ],
    ],
  },
  {
    label: 'Parcelas',
    actions: [
      ['contract.created', 'Contrato cadastrado', 'Contratos cadastrados'],
      ['contract.viewed', 'Contratos consultados', 'Consultas a contratos'],
      [
        'contract.installment_paid',
        'Pagamento de parcela registrado',
        'Pagamentos de parcelas',
      ],
      ['contract.cancelled', 'Contrato cancelado', 'Contratos cancelados'],
    ],
  },
  {
    label: 'E-mails',
    actions: [
      [
        'message_template.created',
        'Modelo de e-mail criado',
        'Modelos criados',
      ],
      [
        'message_template.updated',
        'Modelo de e-mail alterado',
        'Modelos alterados',
      ],
      [
        'message_template.deleted',
        'Modelo de e-mail excluído',
        'Modelos excluídos',
      ],
      [
        'recipient_candidates.viewed',
        'Clientes para e-mail consultados',
        'Consultas de destinatários',
      ],
      [
        'email_sender_settings.updated',
        'Remetente de e-mail alterado',
        'Remetente alterado',
      ],
      [
        'email_sender_settings.viewed',
        'Remetente de e-mail consultado',
        'Remetente consultado',
      ],
      [
        'email_dispatch.batch_started',
        'Envio em lote iniciado',
        'Envios iniciados',
      ],
      [
        'email_dispatch.batch_completed',
        'Envio em lote concluído',
        'Envios concluídos',
      ],
      [
        'email_dispatch.batch_failed',
        'Envio em lote interrompido',
        'Envios interrompidos',
      ],
      [
        'email_dispatch.history_viewed',
        'Histórico de envios consultado',
        'Consultas ao histórico de envios',
      ],
    ],
  },
  {
    label: 'Backup',
    actions: [
      ['backup.created', 'Backup criado', 'Backups criados'],
      [
        'backup.restore_reviewed',
        'Backup revisado para restauração',
        'Revisões de backup',
      ],
      [
        'backup.restore_authorized',
        'Restauração autorizada',
        'Autorizações de restauração',
      ],
      [
        'backup.restore_applied',
        'Backup restaurado',
        'Restaurações concluídas',
      ],
      [
        'backup.reminder_updated',
        'Lembrete de backup atualizado',
        'Lembretes de backup',
      ],
    ],
  },
  {
    label: 'Acesso',
    actions: [
      ['auth.owner_setup', 'Conta do proprietário criada', 'Criação da conta'],
      ['auth.login', 'Entrada realizada', 'Entradas'],
      ['auth.logout', 'Saída realizada', 'Saídas'],
      ['auth.access_denied', 'Acesso negado', 'Acessos negados'],
      ['auth.owner_profile_view', 'Perfil consultado', 'Consultas ao perfil'],
      ['audit.log_view', 'Histórico consultado', 'Consultas ao histórico'],
    ],
  },
] as const

export type AuditActionFilter =
  (typeof AUDIT_ACTION_GROUPS)[number]['actions'][number][0]

export const AUDIT_ACTION_LABELS: Readonly<Record<string, string>> =
  Object.fromEntries(
    AUDIT_ACTION_GROUPS.flatMap((group) =>
      group.actions.map(([action, label]) => [action, label]),
    ),
  )

export type AuditResultFilter = 'success' | 'denied' | 'failure'

export interface AuditFilters {
  action: AuditActionFilter | null
  result: AuditResultFilter | null
}

export interface AuditEventPage {
  items: AuditEvent[]
  nextCursor: AuditCursor | null
}

interface AuditEventListResponse {
  items: AuditEvent[]
  next_cursor: AuditCursor | null
}

export type AuthenticatedGet = <T>(path: string) => Promise<T>

export async function listAuditEvents(
  authenticatedGet: AuthenticatedGet,
  options: {
    limit: number
    cursor?: AuditCursor | null
    filters?: AuditFilters
  },
): Promise<AuditEventPage> {
  const query = new URLSearchParams({ limit: String(options.limit) })
  if (options.filters?.action != null) {
    query.set('action', options.filters.action)
  }
  if (options.filters?.result != null) {
    query.set('result', options.filters.result)
  }
  if (options.cursor != null) {
    query.set('before_occurred_at', options.cursor.occurred_at)
    query.set('before_id', options.cursor.id)
  }

  const response = await authenticatedGet<AuditEventListResponse>(
    `/audit/events?${query.toString()}`,
  )
  return {
    items: response.items.map(({ occurred_at, action, result }) => ({
      occurred_at,
      action,
      result,
    })),
    nextCursor: response.next_cursor,
  }
}

// Consultas (abrir uma pasta, ver o histórico) e entradas e saídas são
// registradas, mas não mudam os clientes; o Início mostra só o que foi feito
// neles. O histórico completo continua com todas as ações.
const READ_ONLY_ACTIONS = new Set<string>([
  'auth.login',
  'auth.logout',
  'auth.access_denied',
  'client_folder.viewed',
  'document.viewed',
  'contract.viewed',
  'recipient_candidates.viewed',
  'email_sender_settings.viewed',
  'email_dispatch.history_viewed',
  'auth.owner_profile_view',
  'audit.log_view',
])

export function isReadOnlyAuditAction(action: string): boolean {
  return READ_ONLY_ACTIONS.has(action)
}

export async function listRecentAuditEvents(
  authenticatedGet: AuthenticatedGet,
): Promise<AuditEvent[]> {
  const page = await listAuditEvents(authenticatedGet, { limit: 100 })
  return page.items
    .filter((event) => !isReadOnlyAuditAction(event.action))
    .slice(0, 5)
}
