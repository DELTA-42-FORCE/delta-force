"""Porta de leitura agregada da tela Início."""

from datetime import date
from typing import Protocol

from crm_api.domain.overview.entities import (
    AttentionClient,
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
