"""Entidades de leitura da tela Início (números do dia e pendências)."""

from dataclasses import dataclass
from datetime import date, datetime
from uuid import UUID


@dataclass(frozen=True, slots=True)
class OverviewTotals:
    """Contagens e somas agregadas; valores monetários em centavos inteiros."""

    clients_total: int
    documents_total: int
    documents_pending: int
    documents_incorrect: int
    contracts_active: int
    overdue_installments: int
    overdue_amount_cents: int
    receivable_amount_cents: int
    # Números dos gráficos do Início; o padrão zero mantém leituras antigas.
    clients_new_this_month: int = 0
    overdue_clients: int = 0
    documents_received: int = 0
    documents_untracked: int = 0
    contracted_amount_cents: int = 0
    received_amount_cents: int = 0


@dataclass(frozen=True, slots=True)
class AttentionClient:
    """Cliente com algo a resolver; só o nome de identificação é exposto."""

    client_id: UUID
    display_name: str
    overdue_installments: int
    oldest_overdue_due_date: date | None
    pending_documents: int
    incorrect_documents: int
    overdue_amount_cents: int = 0


@dataclass(frozen=True, slots=True)
class UpcomingInstallment:
    client_id: UUID
    display_name: str
    contract_id: UUID
    installment_id: UUID
    number: int
    installment_count: int
    due_date: date
    amount_cents: int


@dataclass(frozen=True, slots=True)
class RecentClient:
    client_id: UUID
    display_name: str
    updated_at: datetime


@dataclass(frozen=True, slots=True)
class MonthlyInstallments:
    """Parcelas de um mês de vencimento, separadas pela situação de hoje.

    ``month`` é o primeiro dia do mês. Pagas contam pelo vencimento, não pela
    data do pagamento; contratos cancelados ficam de fora.
    """

    month: date
    paid_cents: int
    overdue_cents: int
    upcoming_cents: int


@dataclass(frozen=True, slots=True)
class Overview:
    as_of: date
    totals: OverviewTotals
    attention: tuple[AttentionClient, ...]
    upcoming_installments: tuple[UpcomingInstallment, ...]
    recent_clients: tuple[RecentClient, ...]
    monthly_installments: tuple[MonthlyInstallments, ...] = ()
