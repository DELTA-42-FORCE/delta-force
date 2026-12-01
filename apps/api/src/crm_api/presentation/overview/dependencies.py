"""Fiação HTTP do caso de uso da tela Início."""

from crm_api.application.audit.record_audit_event import RecordAuditEventUseCase
from crm_api.application.overview.get_client_situations import (
    GetClientSituationsUseCase,
)
from crm_api.application.overview.get_overview import GetOverviewUseCase
from crm_api.infrastructure.audit.repositories import SqlAlchemyAuditEventRepository
from crm_api.infrastructure.audit.transactions import SqlAlchemyTransaction
from crm_api.infrastructure.overview.repositories import SqlAlchemyOverviewRepository
from crm_api.presentation.dependencies import DatabaseSession


def get_overview_use_case(session: DatabaseSession) -> GetOverviewUseCase:
    return GetOverviewUseCase(
        overview=SqlAlchemyOverviewRepository(session),
        audit=RecordAuditEventUseCase(events=SqlAlchemyAuditEventRepository(session)),
        transaction=SqlAlchemyTransaction(session),
    )


def get_client_situations_use_case(
    session: DatabaseSession,
) -> GetClientSituationsUseCase:
    return GetClientSituationsUseCase(overview=SqlAlchemyOverviewRepository(session))
