"""Situação dos clientes da página: caso de uso e rota."""

from collections.abc import Iterator, Sequence
from datetime import date
from types import SimpleNamespace
from typing import Annotated
from unittest.mock import AsyncMock
from uuid import UUID, uuid4

import pytest
from fastapi import Depends, HTTPException, status
from fastapi.testclient import TestClient

from crm_api.application.overview.get_client_situations import (
    MAX_CLIENTS,
    GetClientSituationsUseCase,
)
from crm_api.domain.auth.entities import User
from crm_api.domain.overview.entities import AttentionClient
from crm_api.main import app
from crm_api.presentation.auth import dependencies as auth_dependencies
from crm_api.presentation.overview import dependencies as overview_dependencies

OWNER = User(
    id=UUID("00000000-0000-0000-0000-000000000051"),
    email="owner-situations@deltaforce.internal",
    full_name="Owner Situations Synthetic",
    password_hash="not-returned",
    is_active=True,
)
LATE = AttentionClient(
    client_id=UUID("00000000-0000-0000-0000-000000000052"),
    display_name="Cliente Sintético Atrasado",
    overdue_installments=2,
    oldest_overdue_due_date=date(2026, 10, 15),
    pending_documents=1,
    incorrect_documents=0,
    overdue_amount_cents=200_000,
)


class FakeOverview:
    def __init__(self) -> None:
        self.calls: list[tuple[date, tuple[UUID, ...]]] = []

    async def client_situations(
        self, *, as_of: date, client_ids: Sequence[UUID]
    ) -> list[AttentionClient]:
        self.calls.append((as_of, tuple(client_ids)))
        return [LATE]


async def test_use_case_asks_once_per_client_and_keeps_the_order() -> None:
    repository = FakeOverview()
    use_case = GetClientSituationsUseCase(overview=repository)
    first, second = uuid4(), uuid4()

    items = await use_case.execute(
        client_ids=[first, second, first], as_of=date(2026, 12, 1)
    )

    assert items == (LATE,)
    assert repository.calls == [(date(2026, 12, 1), (first, second))]


async def test_use_case_refuses_more_than_a_page_of_clients() -> None:
    use_case = GetClientSituationsUseCase(overview=FakeOverview())

    with pytest.raises(ValueError):
        await use_case.execute(
            client_ids=[uuid4() for _ in range(MAX_CLIENTS + 1)],
            as_of=date(2026, 12, 1),
        )


@pytest.fixture
def situations_client() -> Iterator[tuple[TestClient, AsyncMock]]:
    execute = AsyncMock(return_value=(LATE,))
    app.dependency_overrides[overview_dependencies.get_client_situations_use_case] = (
        lambda: SimpleNamespace(execute=execute)
    )
    try:
        with TestClient(app) as client:
            yield client, execute
    finally:
        app.dependency_overrides.clear()


def test_route_requires_a_session(
    situations_client: tuple[TestClient, AsyncMock],
) -> None:
    client, execute = situations_client

    async def require_token(
        session_token: Annotated[
            str | None, Depends(auth_dependencies.get_bearer_token)
        ],
    ) -> User:
        # Sem token, a dependência real rejeita antes de consultar o banco.
        if session_token is None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED)
        return OWNER

    app.dependency_overrides[auth_dependencies.get_current_user] = require_token

    response = client.get(
        "/overview/client-situations", params={"client_id": str(LATE.client_id)}
    )

    assert response.status_code == 401
    execute.assert_not_awaited()


def test_route_returns_only_the_clients_with_something_to_solve(
    situations_client: tuple[TestClient, AsyncMock],
) -> None:
    client, execute = situations_client
    app.dependency_overrides[auth_dependencies.get_current_user] = lambda: OWNER
    other = uuid4()

    response = client.get(
        "/overview/client-situations",
        params=[("client_id", str(LATE.client_id)), ("client_id", str(other))],
    )

    assert response.status_code == 200
    assert response.json() == {
        "items": [
            {
                "client_id": str(LATE.client_id),
                "display_name": "Cliente Sintético Atrasado",
                "overdue_installments": 2,
                "oldest_overdue_due_date": "2026-10-15",
                "pending_documents": 1,
                "incorrect_documents": 0,
                "overdue_amount_cents": 200_000,
            }
        ]
    }
    kwargs = execute.await_args.kwargs
    assert kwargs["client_ids"] == [LATE.client_id, other]
    assert kwargs["as_of"] == date.today()


def test_route_rejects_more_than_a_page_of_clients(
    situations_client: tuple[TestClient, AsyncMock],
) -> None:
    client, execute = situations_client
    app.dependency_overrides[auth_dependencies.get_current_user] = lambda: OWNER

    response = client.get(
        "/overview/client-situations",
        params=[("client_id", str(uuid4())) for _ in range(MAX_CLIENTS + 1)],
    )

    assert response.status_code == 422
    execute.assert_not_awaited()
