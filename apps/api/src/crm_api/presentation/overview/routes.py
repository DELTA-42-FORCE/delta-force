"""Rota HTTP autenticada de leitura da tela Início."""

from dataclasses import asdict
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends

from crm_api.application.overview.get_overview import GetOverviewUseCase
from crm_api.presentation.auth.dependencies import CurrentUser
from crm_api.presentation.overview.dependencies import get_overview_use_case
from crm_api.presentation.overview.schemas import (
    AttentionClientResponse,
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
