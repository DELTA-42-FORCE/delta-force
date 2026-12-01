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
    expect(authenticatedGet).toHaveBeenCalledWith('/audit/events?limit=100')
  })

  it('keeps only actions that changed something, up to five', async () => {
    const event = (action: string, minute: number) => ({
      occurred_at: `2026-08-22T18:${String(minute).padStart(2, '0')}:00Z`,
      action,
      result: 'success',
    })
    const authenticatedGet = vi.fn().mockResolvedValue({
      items: [
        event('client_folder.viewed', 59),
        event('document.stored', 58),
        event('audit.log_view', 57),
        event('contract.installment_paid', 56),
        event('client_folder.updated', 55),
        event('document.status_updated', 54),
        event('auth.login', 53),
        event('client_folder.created', 52),
      ],
      next_cursor: null,
    })

    const events = await listRecentAuditEvents(authenticatedGet)

    expect(events.map((item) => item.action)).toEqual([
      'document.stored',
      'contract.installment_paid',
      'client_folder.updated',
      'document.status_updated',
      'client_folder.created',
    ])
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
