"""Situação de uma página de clientes: atraso e documentos a resolver."""

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date
from uuid import UUID

from crm_api.domain.overview.entities import AttentionClient
from crm_api.domain.overview.repositories import OverviewRepository

MAX_CLIENTS = 100


@dataclass(frozen=True, slots=True)
class GetClientSituationsUseCase:
    """Complementa a lista de clientes, que já foi auditada como consulta.

    Devolve só contagens e datas dos clientes pedidos, sem dado pessoal além
    do nome de identificação que a lista já mostrou; por isso não grava um
    segundo evento de auditoria para a mesma tela.
    """

    overview: OverviewRepository

    async def execute(
        self, *, client_ids: Sequence[UUID], as_of: date
    ) -> tuple[AttentionClient, ...]:
        unique = tuple(dict.fromkeys(client_ids))
        if len(unique) > MAX_CLIENTS:
            raise ValueError(f"at most {MAX_CLIENTS} clients per request")
        return tuple(
            await self.overview.client_situations(as_of=as_of, client_ids=unique)
        )
