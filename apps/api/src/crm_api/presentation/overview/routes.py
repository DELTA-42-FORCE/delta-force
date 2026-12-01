"""Rota HTTP autenticada de leitura da tela Início."""

from dataclasses import asdict
from datetime import date
from typing import Annotated

from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status

from crm_api.application.overview.get_client_situations import (
    MAX_CLIENTS,
    GetClientSituationsUseCase,
)
from crm_api.application.overview.get_overview import GetOverviewUseCase
from crm_api.presentation.auth.dependencies import CurrentUser
from crm_api.presentation.overview.dependencies import (
    get_client_situations_use_case,
    get_overview_use_case,
)
from crm_api.presentation.overview.schemas import (
    AttentionClientResponse,
    ClientSituationsResponse,
    MonthlyInstallmentsResponse,
    OverviewResponse,
    RecentClientResponse,
    UpcomingInstallmentResponse,
)

router = APIRouter(prefix="/overview", tags=["overview"])


@router.get("", response_model=OverviewResponse)
async def get_overview(
    current_user: CurrentUser,
    use_case: Annotated[GetOverviewUseCase, Depends(get_overview_use_case)],
) -> OverviewResponse:
    """Números do dia e listas do que pede atenção, numa só chamada."""
    overview = await use_case.execute(actor_user_id=current_user.id, as_of=date.today())
    return OverviewResponse(
        as_of=overview.as_of,
        **asdict(overview.totals),
        attention=[AttentionClientResponse(**asdict(i)) for i in overview.attention],
        upcoming_installments=[
            UpcomingInstallmentResponse(**asdict(i))
            for i in overview.upcoming_installments
        ],
        recent_clients=[
            RecentClientResponse(**asdict(i)) for i in overview.recent_clients
        ],
        monthly_installments=[
            MonthlyInstallmentsResponse(**asdict(i))
            for i in overview.monthly_installments
        ],
    )


@router.get("/client-situations", response_model=ClientSituationsResponse)
async def get_client_situations(
    _: CurrentUser,
    use_case: Annotated[
        GetClientSituationsUseCase, Depends(get_client_situations_use_case)
    ],
    client_id: Annotated[list[UUID], Query()],
) -> ClientSituationsResponse:
    """Parcelas em atraso e documentos a resolver dos clientes da página."""
    if len(client_id) > MAX_CLIENTS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"at most {MAX_CLIENTS} clients per request",
        )
    items = await use_case.execute(client_ids=client_id, as_of=date.today())
    return ClientSituationsResponse(
        items=[AttentionClientResponse(**asdict(item)) for item in items]
    )
