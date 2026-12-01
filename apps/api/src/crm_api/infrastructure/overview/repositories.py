"""Adaptador SQLAlchemy das consultas agregadas da tela Início."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time
from uuid import UUID

from sqlalchemy import ColumnElement, and_, case, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from crm_api.domain.overview.entities import (
    AttentionClient,
    MonthlyInstallments,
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
_RECEIVED = "received_regular"
_ACTIVE = "active"
_CANCELLED = "cancelled"


def _count_status(status: str) -> ColumnElement[int]:
    """Conta documentos de um status dentro de uma consulta agregada."""
    return func.coalesce(
        func.sum(case((DocumentModel.status == status, 1), else_=0)), 0
    )


def _sum_when(condition: ColumnElement[bool], value: ColumnElement[int]):
    """Soma ``value`` só nas linhas em que ``condition`` vale; zero se nenhuma."""
    return func.coalesce(func.sum(case((condition, value), else_=0)), 0)


def _local_month_start(as_of: date) -> datetime:
    """Meia-noite local do primeiro dia do mês, em UTC, para comparar instantes."""
    return datetime.combine(as_of.replace(day=1), time.min).astimezone(UTC)


@dataclass(frozen=True, slots=True)
class SqlAlchemyOverviewRepository:
    """Calcula os números do Início no banco, sem carregar linhas em Python."""

    session: AsyncSession

    async def totals(self, *, as_of: date) -> OverviewTotals:
        clients_total = await self.session.scalar(
            select(func.count()).select_from(ClientFolderModel)
        )
        clients_new = await self.session.scalar(
            select(func.count())
            .select_from(ClientFolderModel)
            .where(ClientFolderModel.created_at >= _local_month_start(as_of))
        )
        documents = (
            await self.session.execute(
                select(
                    func.count(DocumentModel.id),
                    _count_status(_PENDING),
                    _count_status(_INCORRECT),
                    _count_status(_RECEIVED),
                    func.coalesce(
                        func.sum(case((DocumentModel.status.is_(None), 1), else_=0)),
                        0,
                    ),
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
        overdue_clients = await self.session.scalar(
            select(func.count(func.distinct(ContractModel.client_folder_id)))
            .select_from(ContractInstallmentModel)
            .join(
                ContractModel,
                ContractModel.id == ContractInstallmentModel.contract_id,
            )
            .where(
                ContractModel.status == _ACTIVE,
                ContractInstallmentModel.paid_on.is_(None),
                overdue,
            )
        )
        contracted = (
            await self.session.execute(
                select(
                    func.coalesce(func.sum(ContractModel.total_amount_cents), 0),
                    func.coalesce(func.sum(ContractModel.deposit_amount_cents), 0),
                ).where(ContractModel.status == _ACTIVE)
            )
        ).one()
        paid_installments = await self.session.scalar(
            select(func.coalesce(func.sum(ContractInstallmentModel.amount_cents), 0))
            .select_from(ContractInstallmentModel)
            .join(
                ContractModel,
                ContractModel.id == ContractInstallmentModel.contract_id,
            )
            .where(
                ContractModel.status == _ACTIVE,
                ContractInstallmentModel.paid_on.is_not(None),
            )
        )
        return OverviewTotals(
            clients_total=int(clients_total or 0),
            documents_total=int(documents[0]),
            documents_pending=int(documents[1]),
            documents_incorrect=int(documents[2]),
            contracts_active=int(contracts_active or 0),
            overdue_installments=int(money[0]),
            overdue_amount_cents=int(money[1]),
            receivable_amount_cents=int(money[2]),
            clients_new_this_month=int(clients_new or 0),
            overdue_clients=int(overdue_clients or 0),
            documents_received=int(documents[3]),
            documents_untracked=int(documents[4]),
            contracted_amount_cents=int(contracted[0]),
            # Recebido = sinal + parcelas pagas dos contratos ativos.
            received_amount_cents=int(contracted[1]) + int(paid_installments or 0),
        )

    async def attention(self, *, as_of: date, limit: int) -> list[AttentionClient]:
        return await self._attention(as_of=as_of, limit=limit, client_ids=None)

    async def client_situations(
        self, *, as_of: date, client_ids: Sequence[UUID]
    ) -> list[AttentionClient]:
        if not client_ids:
            return []
        return await self._attention(as_of=as_of, limit=None, client_ids=client_ids)

    async def _attention(
        self,
        *,
        as_of: date,
        limit: int | None,
        client_ids: Sequence[UUID] | None,
    ) -> list[AttentionClient]:
        """Clientes com parcela em atraso ou documento a resolver.

        Sem ``client_ids``, os primeiros ``limit`` pela urgência (tela Início);
        com ``client_ids``, só esses clientes (coluna Situação da lista).
        """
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
        )
        if client_ids is not None:
            statement = statement.where(ClientFolderModel.id.in_(client_ids))
        if limit is not None:
            statement = statement.limit(limit)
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

    async def monthly_installments(
        self, *, as_of: date, start: date, end: date
    ) -> list[MonthlyInstallments]:
        # Agrupa por dia de vencimento (portável entre bancos) e junta os dias
        # do mesmo mês aqui: são no máximo algumas centenas de linhas.
        amount = ContractInstallmentModel.amount_cents
        paid = ContractInstallmentModel.paid_on.is_not(None)
        overdue = and_(
            ContractInstallmentModel.paid_on.is_(None),
            ContractInstallmentModel.due_date < as_of,
        )
        statement = (
            select(
                ContractInstallmentModel.due_date,
                _sum_when(paid, amount),
                _sum_when(overdue, amount),
                func.coalesce(func.sum(amount), 0),
            )
            .select_from(ContractInstallmentModel)
            .join(
                ContractModel,
                ContractModel.id == ContractInstallmentModel.contract_id,
            )
            .where(
                ContractModel.status != _CANCELLED,
                ContractInstallmentModel.due_date >= start,
                ContractInstallmentModel.due_date <= end,
            )
            .group_by(ContractInstallmentModel.due_date)
        )
        months: dict[date, list[int]] = {}
        for due_date, paid_cents, overdue_cents, total_cents in (
            await self.session.execute(statement)
        ).all():
            bucket = months.setdefault(due_date.replace(day=1), [0, 0, 0])
            bucket[0] += int(paid_cents)
            bucket[1] += int(overdue_cents)
            bucket[2] += int(total_cents) - int(paid_cents) - int(overdue_cents)
        return [
            MonthlyInstallments(
                month=month,
                paid_cents=values[0],
                overdue_cents=values[1],
                upcoming_cents=values[2],
            )
            for month, values in sorted(months.items())
        ]
