"""Adaptador SQLAlchemy das consultas agregadas da tela Início."""

from dataclasses import dataclass
from datetime import date

from sqlalchemy import ColumnElement, case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from crm_api.domain.overview.entities import (
    AttentionClient,
    OverviewTotals,
    RecentClient,
    UpcomingInstallment,
)
from crm_api.infrastructure.clients.models import ClientFolderModel
from crm_api.infrastructure.contracts.models import (
    ContractInstallmentModel,
    ContractModel,
)
from crm_api.infrastructure.documents.models import DocumentModel
from crm_api.infrastructure.timestamps import as_utc

_PENDING = "pending"
_INCORRECT = "incorrect_incomplete"
_ACTIVE = "active"


def _count_status(status: str) -> ColumnElement[int]:
    """Conta documentos de um status dentro de uma consulta agregada."""
    return func.coalesce(
        func.sum(case((DocumentModel.status == status, 1), else_=0)), 0
    )


@dataclass(frozen=True, slots=True)
class SqlAlchemyOverviewRepository:
    """Calcula os números do Início no banco, sem carregar linhas em Python."""

    session: AsyncSession

    async def totals(self, *, as_of: date) -> OverviewTotals:
        clients_total = await self.session.scalar(
            select(func.count()).select_from(ClientFolderModel)
        )
        documents = (
            await self.session.execute(
                select(
                    func.count(DocumentModel.id),
                    _count_status(_PENDING),
                    _count_status(_INCORRECT),
                )
            )
        ).one()
        contracts_active = await self.session.scalar(
            select(func.count())
            .select_from(ContractModel)
            .where(ContractModel.status == _ACTIVE)
        )
        overdue = ContractInstallmentModel.due_date < as_of
        money = (
            await self.session.execute(
                select(
                    func.coalesce(func.sum(case((overdue, 1), else_=0)), 0),
                    func.coalesce(
                        func.sum(
                            case(
                                (overdue, ContractInstallmentModel.amount_cents),
                                else_=0,
                            )
                        ),
                        0,
                    ),
                    func.coalesce(func.sum(ContractInstallmentModel.amount_cents), 0),
                )
                .select_from(ContractInstallmentModel)
                .join(
                    ContractModel,
                    ContractModel.id == ContractInstallmentModel.contract_id,
                )
                .where(
                    ContractModel.status == _ACTIVE,
                    ContractInstallmentModel.paid_on.is_(None),
                )
            )
        ).one()
        return OverviewTotals(
            clients_total=int(clients_total or 0),
            documents_total=int(documents[0]),
            documents_pending=int(documents[1]),
            documents_incorrect=int(documents[2]),
            contracts_active=int(contracts_active or 0),
            overdue_installments=int(money[0]),
            overdue_amount_cents=int(money[1]),
            receivable_amount_cents=int(money[2]),
        )

    async def attention(self, *, as_of: date, limit: int) -> list[AttentionClient]:
        overdue_sq = (
            select(
                ContractModel.client_folder_id.label("client_id"),
                func.count(ContractInstallmentModel.id).label("overdue_count"),
                func.min(ContractInstallmentModel.due_date).label("oldest_due"),
                func.sum(ContractInstallmentModel.amount_cents).label("overdue_amount"),
            )
            .select_from(ContractInstallmentModel)
            .join(
                ContractModel,
                ContractModel.id == ContractInstallmentModel.contract_id,
            )
            .where(
                ContractModel.status == _ACTIVE,
                ContractInstallmentModel.paid_on.is_(None),
                ContractInstallmentModel.due_date < as_of,
            )
            .group_by(ContractModel.client_folder_id)
            .subquery()
        )
        documents_sq = (
            select(
                DocumentModel.client_folder_id.label("client_id"),
                _count_status(_PENDING).label("pending_count"),
                _count_status(_INCORRECT).label("incorrect_count"),
            )
            .group_by(DocumentModel.client_folder_id)
            .subquery()
        )
        overdue_count = func.coalesce(overdue_sq.c.overdue_count, 0)
        pending_count = func.coalesce(documents_sq.c.pending_count, 0)
        incorrect_count = func.coalesce(documents_sq.c.incorrect_count, 0)
        statement = (
            select(
                ClientFolderModel.id,
                ClientFolderModel.display_name,
                overdue_count,
                overdue_sq.c.oldest_due,
                pending_count,
                incorrect_count,
                func.coalesce(overdue_sq.c.overdue_amount, 0),
            )
            .select_from(ClientFolderModel)
            .outerjoin(overdue_sq, overdue_sq.c.client_id == ClientFolderModel.id)
            .outerjoin(documents_sq, documents_sq.c.client_id == ClientFolderModel.id)
            .where((overdue_count + pending_count + incorrect_count) > 0)
            .order_by(
                overdue_count.desc(),
                overdue_sq.c.oldest_due.is_(None),
                overdue_sq.c.oldest_due.asc(),
                incorrect_count.desc(),
                pending_count.desc(),
                ClientFolderModel.display_name.asc(),
                ClientFolderModel.id.asc(),
            )
            .limit(limit)
        )
        rows = (await self.session.execute(statement)).all()
        return [
            AttentionClient(
                client_id=row[0],
                display_name=row[1],
                overdue_installments=int(row[2]),
                oldest_overdue_due_date=row[3],
                pending_documents=int(row[4]),
                incorrect_documents=int(row[5]),
                overdue_amount_cents=int(row[6]),
            )
            for row in rows
        ]

    async def upcoming_installments(
        self, *, start: date, end: date, limit: int
    ) -> list[UpcomingInstallment]:
        statement = (
            select(
                ClientFolderModel.id,
                ClientFolderModel.display_name,
                ContractModel.id,
                ContractInstallmentModel.id,
                ContractInstallmentModel.number,
                ContractModel.installment_count,
                ContractInstallmentModel.due_date,
                ContractInstallmentModel.amount_cents,
            )
            .select_from(ContractInstallmentModel)
            .join(
                ContractModel,
                ContractModel.id == ContractInstallmentModel.contract_id,
            )
            .join(
                ClientFolderModel,
                ClientFolderModel.id == ContractModel.client_folder_id,
            )
            .where(
                ContractModel.status == _ACTIVE,
                ContractInstallmentModel.paid_on.is_(None),
                ContractInstallmentModel.due_date >= start,
                ContractInstallmentModel.due_date <= end,
            )
            .order_by(
                ContractInstallmentModel.due_date.asc(),
                ContractInstallmentModel.number.asc(),
                ContractInstallmentModel.id.asc(),
            )
            .limit(limit)
        )
        rows = (await self.session.execute(statement)).all()
        return [
            UpcomingInstallment(
                client_id=row[0],
                display_name=row[1],
                contract_id=row[2],
                installment_id=row[3],
                number=int(row[4]),
                installment_count=int(row[5]),
                due_date=row[6],
                amount_cents=int(row[7]),
            )
            for row in rows
        ]

    async def recent_clients(self, *, limit: int) -> list[RecentClient]:
        statement = (
            select(
                ClientFolderModel.id,
                ClientFolderModel.display_name,
                ClientFolderModel.updated_at,
            )
            .order_by(ClientFolderModel.updated_at.desc(), ClientFolderModel.id.desc())
            .limit(limit)
        )
        rows = (await self.session.execute(statement)).all()
        return [
            RecentClient(
                client_id=row[0],
                display_name=row[1],
                updated_at=as_utc(row[2]),
            )
            for row in rows
        ]
