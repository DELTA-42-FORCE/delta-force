import { describe, expect, it, vi } from 'vitest'

import { loadOverview } from './homeApi'

describe('loadOverview', () => {
  it('fills the chart numbers when an older local service omits them', async () => {
    const get = vi.fn().mockResolvedValue({
      as_of: '2026-11-30',
      clients_total: 2,
      attention: [],
      upcoming_installments: [],
      recent_clients: [],
    })

    const overview = await loadOverview(get)

    expect(get).toHaveBeenCalledWith('/overview')
    expect(overview.clients_total).toBe(2)
    expect(overview.monthly_installments).toEqual([])
    expect(overview.received_amount_cents).toBe(0)
  })
})
