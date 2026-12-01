"""Contrato HTTP da rota autenticada GET /overview."""

from collections.abc import Iterator
from datetime import UTC, date, datetime
from typing import Annotated
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import UUID

import pytest
from fastapi import Depends, HTTPException, status
from fastapi.testclient import TestClient

from crm_api.domain.auth.entities import User
from crm_api.domain.overview.entities import (
    AttentionClient,
    MonthlyInstallments,
    Overview,
    OverviewTotals,
    RecentClient,
    UpcomingInstallment,
)
from crm_api.main import app
from crm_api.presentation.auth import dependencies as auth_dependencies
from crm_api.presentation.overview import dependencies as overview_dependencies

OWNER = User(
    id=UUID("00000000-0000-0000-0000-000000000041"),
    email="owner-overview@deltaforce.internal",
    full_name="Owner Overview Synthetic",
    password_hash="not-returned",
    is_active=True,
)
CLIENT_ID = UUID("00000000-0000-0000-0000-000000000042")
CONTRACT_ID = UUID("00000000-0000-0000-0000-000000000043")
INSTALLMENT_ID = UUID("00000000-0000-0000-0000-000000000044")


def _overview() -> Overview:
    return Overview(
        as_of=date(2026, 11, 30),
        totals=OverviewTotals(
            clients_total=1,
            documents_total=3,
            documents_pending=1,
            documents_incorrect=1,
            contracts_active=1,
            overdue_installments=1,
            overdue_amount_cents=10_000,
            receivable_amount_cents=30_000,
            clients_new_this_month=1,
            overdue_clients=1,
            documents_received=1,
            documents_untracked=0,
            contracted_amount_cents=600_000,
            received_amount_cents=250_000,
        ),
        attention=(
            AttentionClient(
                client_id=CLIENT_ID,
                display_name="Cliente Sintético",
                overdue_installments=1,
                oldest_overdue_due_date=date(2026, 11, 10),
                pending_documents=1,
                incorrect_documents=1,
                overdue_amount_cents=150_000,
            ),
        ),
        upcoming_installments=(
            UpcomingInstallment(
                client_id=CLIENT_ID,
                display_name="Cliente Sintético",
                contract_id=CONTRACT_ID,
                installment_id=INSTALLMENT_ID,
                number=2,
                installment_count=3,
                due_date=date(2026, 12, 10),
                amount_cents=10_000,
            ),
        ),
        recent_clients=(
            RecentClient(
                client_id=CLIENT_ID,
                display_name="Cliente Sintético",
                updated_at=datetime(2026, 11, 29, 12, tzinfo=UTC),
            ),
        ),
        monthly_installments=(
            MonthlyInstallments(
                month=date(2026, 11, 1),
                paid_cents=50_000,
                overdue_cents=10_000,
                upcoming_cents=0,
            ),
        ),
    )


@pytest.fixture
def overview_client() -> Iterator[tuple[TestClient, AsyncMock]]:
    execute = AsyncMock(return_value=_overview())
    app.dependency_overrides[overview_dependencies.get_overview_use_case] = (
        lambda: SimpleNamespace(execute=execute)
    )
    try:
        with TestClient(app) as client:
            yield client, execute
    finally:
        app.dependency_overrides.clear()


def test_overview_requires_a_session(
    overview_client: tuple[TestClient, AsyncMock],
) -> None:
    client, execute = overview_client

    async def require_token(
        session_token: Annotated[
            str | None, Depends(auth_dependencies.get_bearer_token)
        ],
    ) -> User:
        # Sem token, a dependência real rejeita antes de consultar qualquer banco.
        if session_token is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED)
        return OWNER

    app.dependency_overrides[auth_dependencies.get_current_user] = require_token

    response = client.get("/overview")

    assert response.status_code == 401
    execute.assert_not_awaited()


def test_overview_returns_the_documented_shape(
    overview_client: tuple[TestClient, AsyncMock],
) -> None:
    client, execute = overview_client
    app.dependency_overrides[auth_dependencies.get_current_user] = lambda: OWNER

    response = client.get("/overview")

    assert response.status_code == 200
    assert response.json() == {
        "as_of": "2026-11-30",
        "clients_total": 1,
        "documents_total": 3,
        "documents_pending": 1,
        "documents_incorrect": 1,
        "contracts_active": 1,
        "overdue_installments": 1,
        "overdue_amount_cents": 10_000,
        "receivable_amount_cents": 30_000,
        "clients_new_this_month": 1,
        "overdue_clients": 1,
        "documents_received": 1,
        "documents_untracked": 0,
        "contracted_amount_cents": 600_000,
        "received_amount_cents": 250_000,
        "attention": [
            {
                "client_id": str(CLIENT_ID),
                "display_name": "Cliente Sintético",
                "overdue_installments": 1,
                "oldest_overdue_due_date": "2026-11-10",
                "pending_documents": 1,
                "incorrect_documents": 1,
                "overdue_amount_cents": 150_000,
            }
        ],
        "upcoming_installments": [
            {
                "client_id": str(CLIENT_ID),
                "display_name": "Cliente Sintético",
                "contract_id": str(CONTRACT_ID),
                "installment_id": str(INSTALLMENT_ID),
                "number": 2,
                "installment_count": 3,
                "due_date": "2026-12-10",
                "amount_cents": 10_000,
            }
        ],
        "recent_clients": [
            {
                "client_id": str(CLIENT_ID),
                "display_name": "Cliente Sintético",
                "updated_at": "2026-11-29T12:00:00Z",
            }
        ],
        "monthly_installments": [
            {
                "month": "2026-11-01",
                "paid_cents": 50_000,
                "overdue_cents": 10_000,
                "upcoming_cents": 0,
            }
        ],
    }
    kwargs = execute.await_args.kwargs
    assert kwargs["actor_user_id"] == OWNER.id
    assert kwargs["as_of"] == date.today()
