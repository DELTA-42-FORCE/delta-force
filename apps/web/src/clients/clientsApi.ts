import type { DownloadedFile } from '../lib/apiClient'

export interface ClientFolder {
  id: string
  display_name: string
  email: string | null
  profile_data: Record<string, string>
  created_at: string
  updated_at: string
}

export interface ClientCursor {
  display_name: string
  id: string
}

export interface ClientFolderPage {
  items: ClientFolder[]
  nextCursor: ClientCursor | null
}

interface ClientFolderListResponse {
  items: ClientFolder[]
  next_cursor: ClientCursor | null
}

export type AuthenticatedGet = <T>(path: string) => Promise<T>
export type AuthenticatedRequest = <T>(
  path: string,
  options: { method: string; body?: unknown },
) => Promise<T>
export type AuthenticatedDownload = (path: string) => Promise<DownloadedFile>

export async function listClientFolders(
  authenticatedGet: AuthenticatedGet,
  options: {
    limit: number
    query?: string | null
    cursor?: ClientCursor | null
  },
): Promise<ClientFolderPage> {
  const query = new URLSearchParams({ limit: String(options.limit) })
  if (options.query) {
    query.set('query', options.query)
  }
  if (options.cursor != null) {
    query.set('before_display_name', options.cursor.display_name)
    query.set('before_id', options.cursor.id)
  }

  const response = await authenticatedGet<ClientFolderListResponse>(
    `/clients?${query.toString()}`,
  )
  return {
    items: response.items,
    nextCursor: response.next_cursor,
  }
}

export async function getClientFolder(
  authenticatedGet: AuthenticatedGet,
  id: string,
): Promise<ClientFolder> {
  return authenticatedGet<ClientFolder>(`/clients/${id}`)
}

export async function createClientFolder(
  authenticatedRequest: AuthenticatedRequest,
  input: {
    display_name: string
    email?: string | null
    profile_data?: Record<string, string>
  },
): Promise<ClientFolder> {
  return authenticatedRequest<ClientFolder>('/clients', {
    method: 'POST',
    body: input,
  })
}

export async function updateClientFolder(
  authenticatedRequest: AuthenticatedRequest,
  id: string,
  input: {
    display_name: string
    email?: string | null
    profile_data?: Record<string, string>
  },
): Promise<ClientFolder> {
  return authenticatedRequest<ClientFolder>(`/clients/${id}`, {
    method: 'PUT',
    body: input,
  })
}

export async function exportClientProfile(
  authenticatedDownload: AuthenticatedDownload,
  id: string,
): Promise<DownloadedFile> {
  return authenticatedDownload(`/clients/${id}/profile.pdf`)
}

/** Situação de um cliente da lista: atraso e documentos a resolver. */
export interface ClientSituation {
  client_id: string
  overdue_installments: number
  oldest_overdue_due_date: string | null
  pending_documents: number
  incorrect_documents: number
  overdue_amount_cents: number
}

/** Só os clientes pedidos que têm algo a resolver voltam; os outros estão em dia. */
export async function listClientSituations(
  authenticatedGet: AuthenticatedGet,
  clientIds: string[],
): Promise<ClientSituation[]> {
  if (clientIds.length === 0) return []
  const query = new URLSearchParams()
  for (const id of clientIds) query.append('client_id', id)
  const response = await authenticatedGet<{ items: ClientSituation[] }>(
    `/overview/client-situations?${query.toString()}`,
  )
  return response.items
}
