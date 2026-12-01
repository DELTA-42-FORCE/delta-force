import { cleanup, render, screen, within } from '@testing-library/react'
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
  clients_new_this_month: 0,
  overdue_clients: 0,
  documents_received: 0,
  documents_untracked: 0,
  contracted_amount_cents: 0,
  received_amount_cents: 0,
  attention: [],
  upcoming_installments: [],
  recent_clients: [],
  monthly_installments: [],
}

function month(
  value: string,
  paid: number,
  overdue: number,
  upcoming: number,
): Overview['monthly_installments'][number] {
  return {
    month: value,
    paid_cents: paid,
    overdue_cents: overdue,
    upcoming_cents: upcoming,
  }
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
  clients_new_this_month: 2,
  overdue_clients: 2,
  documents_received: 100,
  documents_untracked: 17,
  contracted_amount_cents: 2_400_000,
  received_amount_cents: 600_000,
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
  monthly_installments: [
    month('2026-08-01', 0, 0, 0),
    month('2026-09-01', 100_000, 100_000, 0),
    month('2026-10-01', 200_000, 200_000, 0),
    month('2026-11-01', 100_000, 100_000, 100_000),
    month('2026-12-01', 0, 0, 300_000),
    month('2027-01-01', 0, 0, 300_000),
    month('2027-02-01', 0, 0, 300_000),
    month('2027-03-01', 0, 0, 200_000),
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
    expect(screen.getByText('+2 novos este mês')).toBeVisible()
    expect(screen.getByText('4 parcelas de 2 clientes')).toBeVisible()
    expect(screen.getByText('R$ 4.000,00 em atraso')).toBeVisible()
    // O "R$" do número grande é menor: o valor fica em dois pedaços de texto.
    expect(
      screen.getByText('A receber').closest('.home-figure'),
    ).toHaveTextContent('R$ 18.000,00')
    expect(
      screen.getByText('Já recebido: R$ 6.000,00 de R$ 24.000,00'),
    ).toBeVisible()
    expect(screen.getByText('R$ 14.000,00 a vencer')).toBeVisible()
  })

  it('draws the installments per month with the finding in words', async () => {
    const user = userEvent.setup()
    renderHome(() => Promise.resolve(BUSY))

    expect(
      await screen.findByText(
        'Parcelas de novembro: R$ 3.000,00, R$ 1.000,00 já pagos.',
      ),
    ).toBeVisible()
    expect(
      screen.getByText('R$ 4.000,00 em atraso esperam pagamento.'),
    ).toBeVisible()
    const columns = screen.getByRole('list', {
      name: 'Parcelas por mês de vencimento',
    })
    expect(columns.children).toHaveLength(8)
    expect(
      screen.getByLabelText(
        'outubro de 2026: pagas R$ 2.000,00, em atraso R$ 2.000,00',
      ),
    ).toBeInTheDocument()
    // A tabela dá os mesmos valores sem depender de cor nem de mouse.
    await user.click(screen.getByText('Ver os valores de cada mês'))
    expect(
      screen.getByRole('rowheader', { name: 'dezembro de 2026' }),
    ).toBeVisible()
  })

  it('splits every stored document by situation', async () => {
    renderHome(() => Promise.resolve(BUSY))

    expect(await screen.findByText('documentos guardados')).toBeVisible()
    expect(
      screen.getByText(
        '3 documentos pedem atenção: 2 pendentes e 1 incorreto.',
      ),
    ).toBeVisible()
    expect(
      screen.getByRole('img', {
        name: /Recebidos em ordem: 100 \(83%\); Pendentes: 2/,
      }),
    ).toBeInTheDocument()
  })

  it('lists who needs attention and opens the folder', async () => {
    const user = userEvent.setup()
    const { onOpenClient } = renderHome(() => Promise.resolve(BUSY))

    expect(
      await screen.findByText('3 parcelas em atraso desde 20/09'),
    ).toBeVisible()
    expect(screen.getByText('1 documento pendente')).toBeVisible()
    const attention = screen.getByRole('region', { name: 'Pedem atenção' })
    expect(within(attention).getByText('R$ 3.000,00')).toBeVisible()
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
    expect(screen.getByText('Nenhuma parcela neste período.')).toBeVisible()
    expect(screen.getByText('Nenhum documento guardado ainda.')).toBeVisible()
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
