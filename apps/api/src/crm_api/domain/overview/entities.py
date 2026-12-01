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
class Overview:
    as_of: date
    totals: OverviewTotals
    attention: tuple[AttentionClient, ...]
    upcoming_installments: tuple[UpcomingInstallment, ...]
    recent_clients: tuple[RecentClient, ...]
