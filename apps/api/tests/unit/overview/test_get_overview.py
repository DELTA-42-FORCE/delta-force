"""Caso de uso da tela Início com repositório falso."""

from dataclasses import dataclass, field
from datetime import date
from uuid import UUID, uuid4

import pytest

from crm_api.application.audit.record_audit_event import RecordAuditEventUseCase
from crm_api.application.overview.get_overview import (
    GetOverviewUseCase,
    month_window,
)
from crm_api.domain.audit.entities import (
    AuditAction,
    AuditEvent,
    AuditEventCursor,
    AuditResourceType,
    AuditResult,
)
from crm_api.domain.overview.entities import (
    AttentionClient,
    MonthlyInstallments,
    OverviewTotals,
    RecentClient,
    UpcomingInstallment,
)

TOTALS = OverviewTotals(
    clients_total=3,
    documents_total=5,
    documents_pending=2,
    documents_incorrect=1,
    contracts_active=2,
    overdue_installments=1,
    overdue_amount_cents=10_000,
    receivable_amount_cents=30_000,
)


@dataclass
class FakeAuditEventRepository:
    events: list[AuditEvent] = field(default_factory=list)

    async def append(self, event: AuditEvent) -> None:
        self.events.append(event)

    async def list_recent(
        self,
        *,
        limit: int,
        before: AuditEventCursor | None,
        action: AuditAction | None,
        result: AuditResult | None,
    ) -> list[AuditEvent]:
        del limit, before, action, result
        return []


@dataclass
class FakeTransaction:
    commit_calls: int = 0
    rollback_calls: int = 0

    async def commit(self) -> None:
        self.commit_calls += 1

    async def rollback(self) -> None:
        self.rollback_calls += 1


@dataclass
class FakeOverviewRepository:
    fail: bool = False
    calls: dict[str, object] = field(default_factory=dict)

    async def totals(self, *, as_of: date) -> OverviewTotals:
        if self.fail:
            raise RuntimeError("falha sintética")
        self.calls["totals"] = as_of
        return TOTALS

    async def attention(self, *, as_of: date, limit: int) -> list[AttentionClient]:
        self.calls["attention"] = (as_of, limit)
        return []

    async def upcoming_installments(
        self, *, start: date, end: date, limit: int
    ) -> list[UpcomingInstallment]:
        self.calls["upcoming"] = (start, end, limit)
        return []

    async def recent_clients(self, *, limit: int) -> list[RecentClient]:
        self.calls["recent"] = limit
        return []

    async def monthly_installments(
        self, *, as_of: date, start: date, end: date
    ) -> list[MonthlyInstallments]:
        self.calls["monthly"] = (as_of, start, end)
        return [
            MonthlyInstallments(
                month=date(2026, 10, 1),
                paid_cents=20_000,
                overdue_cents=10_000,
                upcoming_cents=0,
            )
        ]


def _build(
    fail: bool = False,
) -> tuple[
    GetOverviewUseCase,
    FakeOverviewRepository,
    FakeAuditEventRepository,
    FakeTransaction,
]:
    repository = FakeOverviewRepository(fail=fail)
    events = FakeAuditEventRepository()
    transaction = FakeTransaction()
    use_case = GetOverviewUseCase(
        overview=repository,
        audit=RecordAuditEventUseCase(events=events),
        transaction=transaction,
    )
    return use_case, repository, events, transaction


async def test_overview_audits_a_single_view_and_commits() -> None:
    use_case, repository, events, transaction = _build()
    actor_id = UUID("00000000-0000-0000-0000-000000000001")

    overview = await use_case.execute(actor_user_id=actor_id, as_of=date(2026, 11, 30))

    assert overview.totals == TOTALS
    assert overview.as_of == date(2026, 11, 30)
    assert repository.calls["attention"] == (date(2026, 11, 30), 8)
    assert repository.calls["upcoming"] == (date(2026, 11, 30), date(2026, 12, 30), 8)
    assert repository.calls["recent"] == 5
    assert repository.calls["monthly"] == (
        date(2026, 11, 30),
        date(2026, 8, 1),
        date(2027, 3, 31),
    )
    assert [item.month for item in overview.monthly_installments] == month_window(
        date(2026, 11, 30)
    )
    october = overview.monthly_installments[2]
    assert (october.paid_cents, october.overdue_cents) == (20_000, 10_000)
    assert overview.monthly_installments[0] == MonthlyInstallments(
        date(2026, 8, 1), 0, 0, 0
    )
    assert transaction.commit_calls == 1
    assert transaction.rollback_calls == 0
    assert len(events.events) == 1
    assert events.events[0].actor_user_id == actor_id
    assert events.events[0].action is AuditAction.CLIENT_FOLDER_VIEWED
    assert events.events[0].resource_type is AuditResourceType.CLIENT_FOLDER
    assert events.events[0].resource_id is None
    assert events.events[0].result is AuditResult.SUCCESS


async def test_overview_rolls_back_without_audit_on_error() -> None:
    use_case, _, events, transaction = _build(fail=True)

    with pytest.raises(RuntimeError):
        await use_case.execute(actor_user_id=uuid4(), as_of=date(2026, 11, 30))

    assert events.events == []
    assert transaction.commit_calls == 0
    assert transaction.rollback_calls == 1


def test_month_window_crosses_the_year_in_order() -> None:
    assert month_window(date(2026, 1, 15)) == [
        date(2025, 10, 1),
        date(2025, 11, 1),
        date(2025, 12, 1),
        date(2026, 1, 1),
        date(2026, 2, 1),
        date(2026, 3, 1),
        date(2026, 4, 1),
        date(2026, 5, 1),
    ]
