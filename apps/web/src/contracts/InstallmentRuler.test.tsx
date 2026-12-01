import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import type { ClientContract } from './contractsApi'
import {
  InstallmentRuler,
  installmentState,
  lateLabel,
} from './InstallmentRuler'

afterEach(cleanup)

function contract(overrides: Partial<ClientContract> = {}): ClientContract {
  return {
    id: 'contract-1',
    client_folder_id: 'folder-1',
    total_amount_cents: 800_000,
    deposit_amount_cents: 200_000,
    balance_amount_cents: 600_000,
    installment_count: 3,
    signal_paid_on: '2026-09-15',
    status: 'active',
    is_overdue: true,
    cancelled_at: null,
    installments: [
      {
        id: 'i1',
        number: 1,
        amount_cents: 200_000,
        due_date: '2026-10-15',
        paid_on: '2026-10-15',
      },
      {
        id: 'i2',
        number: 2,
        amount_cents: 200_000,
        due_date: '2026-11-15',
        paid_on: null,
      },
      {
        id: 'i3',
        number: 3,
        amount_cents: 200_000,
        due_date: '2026-12-15',
        paid_on: null,
      },
    ],
    created_at: '2026-09-15T12:00:00Z',
    updated_at: '2026-09-15T12:00:00Z',
    ...overrides,
  }
}

describe('installmentState', () => {
  it('marca como vencida só a parcela aberta antes de hoje', () => {
    const value = contract()
    const [paid, late, open] = value.installments
    expect(installmentState(value, paid, '2026-12-01')).toBe('paid')
    expect(installmentState(value, late, '2026-12-01')).toBe('late')
    expect(installmentState(value, open, '2026-12-01')).toBe('open')
  })

  it('não aponta atraso quando o servidor não marcou o contrato', () => {
    const value = contract({ is_overdue: false })
    expect(installmentState(value, value.installments[1], '2026-12-01')).toBe(
      'open',
    )
  })
})

describe('lateLabel', () => {
  it('conta os dias de atraso no singular e no plural', () => {
    expect(lateLabel('2026-11-30', '2026-12-01')).toBe('1 dia de atraso')
    expect(lateLabel('2026-11-15', '2026-12-01')).toBe('16 dias de atraso')
  })
})

describe('InstallmentRuler', () => {
  it('soma o sinal e as parcelas pagas e explica a régua em texto', () => {
    render(<InstallmentRuler contract={contract()} />)
    expect(screen.getByText('R$ 4.000,00')).toBeVisible()
    expect(screen.getByText(/R\$ 4\.000,00 a receber/)).toBeVisible()
    expect(
      screen.getByText('Sinal de R$ 2.000,00 pago · 1 parcela paga'),
    ).toBeVisible()
  })

  it('não fala em valor a receber num contrato cancelado', () => {
    render(
      <InstallmentRuler
        contract={contract({ status: 'cancelled', is_overdue: false })}
      />,
    )
    expect(screen.queryByText(/a receber/)).toBeNull()
    expect(screen.getByText('2 não pagas')).toBeVisible()
  })
})
