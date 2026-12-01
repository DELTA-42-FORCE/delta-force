import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Overview } from './homeApi'
import { HomePage } from './HomePage'

const EMPTY: Overview = {
  as_of: '2026-11-30',
  clients_total: 0,
  documents_total: 0,
  documents_pending: 0,
  documents_incorrect: 0,
  contracts_active: 0,
  overdue_installments: 0,
  overdue_amount_cents: 0,
  receivable_amount_cents: 0,
  attention: [],
  upcoming_installments: [],
  recent_clients: [],
}

const BUSY: Overview = {
  as_of: '2026-11-30',
  clients_total: 48,
  documents_total: 120,
  documents_pending: 2,
  documents_incorrect: 1,
  contracts_active: 3,
  overdue_installments: 4,
  overdue_amount_cents: 400_000,
  receivable_amount_cents: 1_800_000,
  attention: [
    {
      client_id: 'c1',
      display_name: 'Antônio Ribeiro',
      overdue_installments: 3,
      oldest_overdue_due_date: '2026-09-20',
      pending_documents: 0,
      incorrect_documents: 0,
      overdue_amount_cents: 300_000,
    },
    {
      client_id: 'c2',
      display_name: 'João Ferreira',
      overdue_installments: 0,
      oldest_overdue_due_date: null,
      pending_documents: 1,
      incorrect_documents: 0,
      overdue_amount_cents: 0,
    },
  ],
  upcoming_installments: [
    {
      client_id: 'c3',
      display_name: 'Maria Souza',
      contract_id: 'k1',
      installment_id: 'p1',
      number: 3,
      installment_count: 6,
      due_date: '2026-12-15',
      amount_cents: 100_000,
    },
  ],
  recent_clients: [
    {
      client_id: 'c3',
      display_name: 'Maria Souza',
      updated_at: '2026-11-30T12:00:00Z',
    },
  ],
}

function renderHome(load: () => Promise<Overview>) {
  const handlers = {
    onOpenClient: vi.fn(),
    onOpenClients: vi.fn(),
    onNewClient: vi.fn(),
  }
  render(
    <HomePage loadOverview={load} activity={<p>atividade</p>} {...handlers} />,
  )
  return handlers
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('HomePage', () => {
  it('shows the figures of the day with correct plurals', async () => {
    renderHome(() => Promise.resolve(BUSY))

    expect(await screen.findByText('48')).toBeVisible()
    expect(screen.getByText('2 pendentes')).toBeVisible()
    expect(screen.getByText('1 incorreto')).toBeVisible()
    // O valor vencido aparece no cartão de atraso e na legenda do a receber.
    expect(screen.getAllByText('R$ 4.000,00 vencidos')).toHaveLength(2)
    // O "R$" do número grande é menor: o valor fica em dois pedaços de texto.
    expect(
      screen.getByText('A receber').closest('.home-figure'),
    ).toHaveTextContent('R$ 18.000,00')
    expect(screen.getByText('R$ 14.000,00 a vencer')).toBeVisible()
  })

  it('lists who needs attention and opens the folder', async () => {
    const user = userEvent.setup()
    const { onOpenClient } = renderHome(() => Promise.resolve(BUSY))

    expect(
      await screen.findByText('3 parcelas vencidas desde 20/09'),
    ).toBeVisible()
    expect(screen.getByText('1 documento pendente')).toBeVisible()
    expect(screen.getByText('R$ 3.000,00')).toBeVisible()
    await user.click(screen.getByRole('button', { name: /Antônio Ribeiro/ }))

    expect(onOpenClient).toHaveBeenCalledWith('c1', 'Antônio Ribeiro')
  })

  it('opens the client of an upcoming installment', async () => {
    const user = userEvent.setup()
    const { onOpenClient } = renderHome(() => Promise.resolve(BUSY))

    expect(await screen.findByText('parcela 3 de 6')).toBeVisible()
    await user.click(screen.getByRole('button', { name: /parcela 3 de 6/ }))

    expect(onOpenClient).toHaveBeenCalledWith('c3', 'Maria Souza')
  })

  it('explains an empty office and offers the first client', async () => {
    const user = userEvent.setup()
    const { onNewClient } = renderHome(() => Promise.resolve(EMPTY))

    expect(await screen.findByText('Nada pedindo atenção agora.')).toBeVisible()
    expect(screen.getByText('tudo em dia')).toBeVisible()
    expect(
      screen.getByText('Nenhuma parcela em aberto vence nos próximos 30 dias.'),
    ).toBeVisible()
    const buttons = screen.getAllByRole('button', { name: 'Novo cliente' })
    await user.click(buttons[buttons.length - 1])

    expect(onNewClient).toHaveBeenCalledOnce()
  })

  it('retries after a failure', async () => {
    const load = vi
      .fn<() => Promise<Overview>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(BUSY)
    const user = userEvent.setup()
    renderHome(load)

    expect(await screen.findByRole('alert')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByText('48')).toBeVisible()
    expect(load).toHaveBeenCalledTimes(2)
  })
})
