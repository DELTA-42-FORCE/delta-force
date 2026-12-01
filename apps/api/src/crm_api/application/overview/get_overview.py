"""Caso de uso que monta o resumo da tela Início e audita a consulta."""

from dataclasses import dataclass
from datetime import date, timedelta
from uuid import UUID

from crm_api.application.audit.record_audit_event import RecordAuditEventUseCase
from crm_api.application.transactions import Transaction
from crm_api.domain.audit.entities import (
    AuditAction,
    AuditActorKind,
    AuditResourceType,
    AuditResult,
)
from crm_api.domain.overview.entities import Overview
from crm_api.domain.overview.repositories import OverviewRepository

ATTENTION_LIMIT = 8
UPCOMING_LIMIT = 8
RECENT_CLIENTS_LIMIT = 5
UPCOMING_WINDOW_DAYS = 30


@dataclass(frozen=True, slots=True)
class GetOverviewUseCase:
    """Consulta números e listas do dia; o "hoje" vem da camada HTTP."""

    overview: OverviewRepository
    audit: RecordAuditEventUseCase
    transaction: Transaction

    async def execute(self, *, actor_user_id: UUID, as_of: date) -> Overview:
        try:
            totals = await self.overview.totals(as_of=as_of)
            attention = await self.overview.attention(
                as_of=as_of, limit=ATTENTION_LIMIT
            )
            upcoming = await self.overview.upcoming_installments(
                start=as_of,
                end=as_of + timedelta(days=UPCOMING_WINDOW_DAYS),
                limit=UPCOMING_LIMIT,
            )
            recent = await self.overview.recent_clients(limit=RECENT_CLIENTS_LIMIT)
            await self.audit.execute(
                actor_kind=AuditActorKind.AUTHENTICATED,
                actor_user_id=actor_user_id,
                action=AuditAction.CLIENT_FOLDER_VIEWED,
                resource_type=AuditResourceType.CLIENT_FOLDER,
                resource_id=None,
                result=AuditResult.SUCCESS,
            )
            await self.transaction.commit()
        except Exception:
            await self.transaction.rollback()
            raise

        return Overview(
            as_of=as_of,
            totals=totals,
            attention=tuple(attention),
            upcoming_installments=tuple(upcoming),
            recent_clients=tuple(recent),
        )
