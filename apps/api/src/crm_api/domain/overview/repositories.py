"""Porta de leitura agregada da tela Início."""

from collections.abc import Sequence
from datetime import date
from typing import Protocol
from uuid import UUID

from crm_api.domain.overview.entities import (
    AttentionClient,
    MonthlyInstallments,
    OverviewTotals,
    RecentClient,
    UpcomingInstallment,
)


class OverviewRepository(Protocol):
    """Consultas agregadas, sem expor ORM ou dialeto de banco."""

    async def totals(self, *, as_of: date) -> OverviewTotals: ...

    async def attention(self, *, as_of: date, limit: int) -> list[AttentionClient]: ...

    async def upcoming_installments(
        self, *, start: date, end: date, limit: int
    ) -> list[UpcomingInstallment]: ...

    async def recent_clients(self, *, limit: int) -> list[RecentClient]: ...

    async def client_situations(
        self, *, as_of: date, client_ids: Sequence[UUID]
    ) -> list[AttentionClient]:
        """Situação só destes clientes; quem está em dia não volta."""
        ...

    async def monthly_installments(
        self, *, as_of: date, start: date, end: date
    ) -> list[MonthlyInstallments]:
        """Meses com parcelas entre ``start`` e ``end``; meses vazios não vêm."""
        ...
