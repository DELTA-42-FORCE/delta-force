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
from crm_api.domain.overview.entities import MonthlyInstallments, Overview
from crm_api.domain.overview.repositories import OverviewRepository

ATTENTION_LIMIT = 8
UPCOMING_LIMIT = 8
RECENT_CLIENTS_LIMIT = 5
UPCOMING_WINDOW_DAYS = 30
# Gráfico de parcelas: três meses para trás, o mês atual e quatro à frente.
MONTHS_BEFORE = 3
MONTHS_AFTER = 4


def _shift_month(first_day: date, months: int) -> date:
    """Primeiro dia do mês deslocado ``months`` meses."""
    index = first_day.year * 12 + first_day.month - 1 + months
    return date(index // 12, index % 12 + 1, 1)


def month_window(as_of: date) -> list[date]:
    """Primeiros dias dos meses mostrados no gráfico, em ordem."""
    current = as_of.replace(day=1)
    return [
        _shift_month(current, offset)
        for offset in range(-MONTHS_BEFORE, MONTHS_AFTER + 1)
    ]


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
            months = month_window(as_of)
            found = {
                item.month: item
                for item in await self.overview.monthly_installments(
                    as_of=as_of,
                    start=months[0],
                    end=_shift_month(months[-1], 1) - timedelta(days=1),
                )
            }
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
            # Todo mês da janela aparece, mesmo sem parcela, para o eixo não pular.
            monthly_installments=tuple(
                found.get(month, MonthlyInstallments(month, 0, 0, 0))
                for month in months
            ),
        )
