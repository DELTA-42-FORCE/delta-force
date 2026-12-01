"""Contratos públicos da tela Início: só nomes de identificação e números."""

from datetime import date, datetime
from uuid import UUID

from pydantic import BaseModel


class AttentionClientResponse(BaseModel):
    client_id: UUID
    display_name: str
    overdue_installments: int
    oldest_overdue_due_date: date | None
    pending_documents: int
    incorrect_documents: int
    overdue_amount_cents: int


class UpcomingInstallmentResponse(BaseModel):
    client_id: UUID
    display_name: str
    contract_id: UUID
    installment_id: UUID
    number: int
    installment_count: int
    due_date: date
    amount_cents: int


class RecentClientResponse(BaseModel):
    client_id: UUID
    display_name: str
    updated_at: datetime


class OverviewResponse(BaseModel):
    as_of: date
    clients_total: int
    documents_total: int
    documents_pending: int
    documents_incorrect: int
    contracts_active: int
    overdue_installments: int
    overdue_amount_cents: int
    receivable_amount_cents: int
    attention: list[AttentionClientResponse]
    upcoming_installments: list[UpcomingInstallmentResponse]
    recent_clients: list[RecentClientResponse]
