import { describe, expect, it, vi } from 'vitest'

import { listAuditEvents, listRecentAuditEvents } from './auditApi'

describe('listRecentAuditEvents', () => {
  it('requests a bounded page and discards internal event fields', async () => {
    const authenticatedGet = vi.fn().mockResolvedValue({
      items: [
        {
          id: 'internal-event-id',
          occurred_at: '2026-08-22T18:30:00Z',
          actor_user_id: 'internal-owner-id',
          action: 'document.stored',
          resource_id: 'internal-resource-id',
          result: 'success',
          context: { route: '/auth/login' },
        },
      ],
      next_cursor: null,
    })

    await expect(listRecentAuditEvents(authenticatedGet)).resolves.toEqual([
      {
        occurred_at: '2026-08-22T18:30:00Z',
        action: 'document.stored',
        result: 'success',
      },
    ])
    expect(authenticatedGet).toHaveBeenCalledWith(
      '/audit/events?limit=5&changes_only=true',
    )
  })

  it('asks the service for changes only, so many folder views never hide them', async () => {
    // Antes o filtro era feito aqui sobre os 100 últimos eventos: depois de
    // muitas pastas abertas, a lista do Início ficava vazia.
    const authenticatedGet = vi.fn().mockResolvedValue({
      items: [],
      next_cursor: null,
    })

    await listRecentAuditEvents(authenticatedGet)

    expect(authenticatedGet.mock.calls[0][0]).toContain('changes_only=true')
    expect(authenticatedGet.mock.calls[0][0]).toContain('limit=5')
  })

  it('encodes both stable cursor fields when loading an older page', async () => {
    const authenticatedGet = vi.fn().mockResolvedValue({
      items: [],
      next_cursor: null,
    })

    await listAuditEvents(authenticatedGet, {
      limit: 20,
      filters: { action: 'auth.login', result: 'denied' },
      cursor: {
        occurred_at: '2026-08-22T18:30:00Z',
        id: '00000000-0000-0000-0000-000000000002',
      },
    })

    expect(authenticatedGet).toHaveBeenCalledWith(
      '/audit/events?limit=20&action=auth.login&result=denied&before_occurred_at=2026-08-22T18%3A30%3A00Z&before_id=00000000-0000-0000-0000-000000000002',
    )
  })
})
