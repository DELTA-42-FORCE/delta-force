"""Consultas agregadas da tela Início sobre SQLite descartável."""

from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from uuid import UUID, uuid4

import pytest
from sqlalchemy import delete

from crm_api.application.audit.record_audit_event import RecordAuditEventUseCase
from crm_api.application.overview.get_overview import GetOverviewUseCase
from crm_api.infrastructure.audit.models import AuditEventModel
from crm_api.infrastructure.audit.repositories import SqlAlchemyAuditEventRepository
from crm_api.infrastructure.audit.transactions import SqlAlchemyTransaction
from crm_api.infrastructure.auth.models import UserModel
from crm_api.infrastructure.clients.models import ClientFolderModel
from crm_api.infrastructure.contracts.models import (
    ContractInstallmentModel,
    ContractModel,
)
from crm_api.infrastructure.database import get_engine, get_session_factory
from crm_api.infrastructure.documents.models import DocumentModel
from crm_api.infrastructure.overview.repositories import SqlAlchemyOverviewRepository

pytestmark = pytest.mark.integration

AS_OF = date(2026, 11, 30)


def _requires_disposable_sqlite() -> None:
    engine = get_engine()
    if engine.dialect.name != "sqlite":
        pytest.skip("requires a sqlite+aiosqlite DATABASE_URL")
    database_path = Path(engine.url.database or "")
    if not database_path.stem.startswith("delta_force_integration_"):
        raise RuntimeError("refusing overview test on non-disposable SQLite database")


@dataclass
class Seed:
    client_ids: list[UUID]
    contract_ids: list[UUID]
    owner_id: UUID


def _client(
    name: str,
    updated_at: datetime | None = None,
    created_at: datetime | None = None,
) -> ClientFolderModel:
    client = ClientFolderModel(
        id=uuid4(),
        display_name=name,
        profile_data={},
        updated_at=updated_at or datetime(2026, 1, 1, tzinfo=UTC),
    )
    if created_at is not None:
        client.created_at = created_at
    return client


def _document(client_id: UUID, status: str | None) -> DocumentModel:
    key = uuid4().hex
    return DocumentModel(
        id=uuid4(),
        client_folder_id=client_id,
        original_filename="sintetico.pdf",
        storage_key=key,
        media_type="application/pdf",
        byte_size=10,
        checksum_sha256="a" * 64,
        status=status,
    )


def _contract(
    client_id: UUID,
    *,
    status: str = "active",
    installments: list[tuple[int, date, bool, int]],
) -> ContractModel:
    contract = ContractModel(
        id=uuid4(),
        client_folder_id=client_id,
        total_amount_cents=300_000,
        deposit_amount_cents=200_000,
        balance_amount_cents=100_000,
        installment_count=len(installments),
        signal_paid_on=date(2026, 1, 1),
        status=status,
        cancelled_at=(
            datetime(2026, 5, 1, tzinfo=UTC) if status == "cancelled" else None
        ),
    )
    contract.installments = [
        ContractInstallmentModel(
            id=uuid4(),
            number=number,
            amount_cents=amount,
            due_date=due,
            paid_on=due if paid else None,
        )
        for number, due, paid, amount in installments
    ]
    return contract


@pytest.fixture
async def seed() -> AsyncIterator[Seed]:
    _requires_disposable_sqlite()
    data = Seed(client_ids=[], contract_ids=[], owner_id=uuid4())
    async with get_session_factory()() as session:
        session.add(
            UserModel(
                id=data.owner_id,
                email=f"overview-{data.owner_id}@deltaforce.internal",
                full_name="Proprietário Início Sintético",
                password_hash="synthetic-password-hash",
            )
        )
        await session.commit()
    try:
        yield data
    finally:
        async with get_session_factory()() as session:
            await session.execute(
                delete(AuditEventModel).where(
                    AuditEventModel.actor_user_id == data.owner_id
                )
            )
            await session.execute(
                delete(ContractInstallmentModel).where(
                    ContractInstallmentModel.contract_id.in_(data.contract_ids)
                )
            )
            await session.execute(
                delete(ContractModel).where(ContractModel.id.in_(data.contract_ids))
            )
            await session.execute(
                delete(DocumentModel).where(
                    DocumentModel.client_folder_id.in_(data.client_ids)
                )
            )
            await session.execute(
                delete(ClientFolderModel).where(
                    ClientFolderModel.id.in_(data.client_ids)
                )
            )
            await session.execute(
                delete(UserModel).where(UserModel.id == data.owner_id)
            )
            await session.commit()


async def _persist(
    seed: Seed,
    clients: list[ClientFolderModel],
    documents: list[DocumentModel] | None = None,
    contracts: list[ContractModel] | None = None,
) -> None:
    async with get_session_factory()() as session:
        session.add_all(clients)
        await session.flush()
        session.add_all(documents or [])
        session.add_all(contracts or [])
        await session.commit()
    seed.client_ids.extend(client.id for client in clients)
    seed.contract_ids.extend(contract.id for contract in contracts or [])


async def test_totals_count_statuses_and_money_of_active_contracts_only(
    seed: Seed,
) -> None:
    async with get_session_factory()() as session:
        baseline = await SqlAlchemyOverviewRepository(session).totals(as_of=AS_OF)

    ana = _client("Ana Sintética")
    bia = _client("Bia Sintética")
    # Pasta antiga: conta no total, mas não entre as novas do mês.
    caio = _client("Caio Sintético", created_at=datetime(2020, 1, 1, tzinfo=UTC))
    documents = [
        _document(ana.id, "pending"),
        _document(ana.id, "pending"),
        _document(ana.id, "incorrect_incomplete"),
        _document(bia.id, "received_regular"),
        _document(bia.id, None),
    ]
    contracts = [
        _contract(
            ana.id,
            installments=[
                (1, date(2026, 11, 29), False, 11_111),  # vencida
                (2, date(2026, 11, 30), False, 22_222),  # vence hoje: não vencida
                (3, date(2026, 10, 1), True, 33_333),  # paga
            ],
        ),
        _contract(
            bia.id,
            status="cancelled",
            installments=[(1, date(2026, 6, 1), False, 99_999)],
        ),
        _contract(
            bia.id,
            status="paid",
            installments=[(1, date(2026, 6, 1), True, 88_888)],
        ),
    ]
    await _persist(seed, [ana, bia, caio], documents, contracts)

    async with get_session_factory()() as session:
        totals = await SqlAlchemyOverviewRepository(session).totals(as_of=AS_OF)

    assert totals.clients_total - baseline.clients_total == 3
    assert totals.documents_total - baseline.documents_total == 5
    assert totals.documents_pending - baseline.documents_pending == 2
    assert totals.documents_incorrect - baseline.documents_incorrect == 1
    assert totals.contracts_active - baseline.contracts_active == 1
    assert totals.overdue_installments - baseline.overdue_installments == 1
    assert totals.overdue_amount_cents - baseline.overdue_amount_cents == 11_111
    assert (
        totals.receivable_amount_cents - baseline.receivable_amount_cents
        == 11_111 + 22_222
    )


async def test_totals_for_the_home_charts(seed: Seed) -> None:
    # As pastas novas são criadas agora; o mês de referência é o de hoje.
    today = date.today()
    async with get_session_factory()() as session:
        baseline = await SqlAlchemyOverviewRepository(session).totals(as_of=today)

    ana = _client("Ana Gráfico Sintética")
    bia = _client("Bia Gráfico Sintética")
    caio = _client(
        "Caio Gráfico Sintético", created_at=datetime(2020, 1, 1, tzinfo=UTC)
    )
    documents = [
        _document(ana.id, "pending"),
        _document(bia.id, "received_regular"),
        _document(bia.id, "received_regular"),
        _document(caio.id, None),
    ]
    long_ago = today - timedelta(days=90)
    contracts = [
        _contract(
            ana.id,
            installments=[
                (1, long_ago, False, 10_000),  # vencida
                (2, long_ago + timedelta(days=1), False, 10_000),  # vencida
                (3, long_ago + timedelta(days=2), True, 30_000),  # paga
            ],
        ),
        _contract(
            bia.id,
            status="cancelled",
            installments=[(1, long_ago, False, 99_999)],
        ),
    ]
    await _persist(seed, [ana, bia, caio], documents, contracts)

    async with get_session_factory()() as session:
        totals = await SqlAlchemyOverviewRepository(session).totals(as_of=today)

    assert totals.clients_new_this_month - baseline.clients_new_this_month == 2
    assert totals.overdue_clients - baseline.overdue_clients == 1
    assert totals.documents_received - baseline.documents_received == 2
    assert totals.documents_untracked - baseline.documents_untracked == 1
    assert totals.contracted_amount_cents - baseline.contracted_amount_cents == 300_000
    # Sinal fixo de R$ 2.000,00 mais a parcela paga; o cancelado não entra.
    assert (
        totals.received_amount_cents - baseline.received_amount_cents
        == 200_000 + 30_000
    )


async def test_monthly_installments_split_by_due_month_and_situation(
    seed: Seed,
) -> None:
    as_of = date(2031, 3, 15)
    window = {"as_of": as_of, "start": date(2031, 1, 1), "end": date(2031, 4, 30)}
    async with get_session_factory()() as session:
        before = await SqlAlchemyOverviewRepository(session).monthly_installments(
            **window
        )

    ana = _client("Ana Mensal Sintética")
    contracts = [
        _contract(
            ana.id,
            installments=[
                (1, date(2031, 1, 10), True, 1_000),
                (2, date(2031, 2, 5), False, 2_000),  # vencida
                (3, date(2031, 3, 10), False, 3_000),  # vencida no mês atual
                (4, date(2031, 3, 20), False, 4_000),  # a vencer
                (5, date(2031, 4, 1), True, 5_000),  # paga adiantada
                (6, date(2031, 5, 1), False, 6_000),  # fora da janela
            ],
        ),
        _contract(
            ana.id,
            status="paid",
            installments=[(1, date(2031, 2, 20), True, 7_000)],
        ),
        _contract(
            ana.id,
            status="cancelled",
            installments=[(1, date(2031, 3, 12), False, 9_999)],
        ),
    ]
    await _persist(seed, [ana], [], contracts)

    async with get_session_factory()() as session:
        after = await SqlAlchemyOverviewRepository(session).monthly_installments(
            **window
        )

    def by_month(items):
        return {
            item.month: (item.paid_cents, item.overdue_cents, item.upcoming_cents)
            for item in items
        }

    old, new = by_month(before), by_month(after)
    zero = (0, 0, 0)

    def delta(month: date) -> tuple[int, int, int]:
        return tuple(  # type: ignore[return-value]
            a - b for a, b in zip(new.get(month, zero), old.get(month, zero))
        )

    assert delta(date(2031, 1, 1)) == (1_000, 0, 0)
    assert delta(date(2031, 2, 1)) == (7_000, 2_000, 0)
    assert delta(date(2031, 3, 1)) == (0, 3_000, 4_000)
    assert delta(date(2031, 4, 1)) == (5_000, 0, 0)
    assert set(new) <= {date(2031, month, 1) for month in range(1, 5)}
    assert [item.month for item in after] == sorted(item.month for item in after)


async def test_attention_ordering_and_exclusion_of_clients_without_issues(
    seed: Seed,
) -> None:
    def overdue(*dates: date) -> list[tuple[int, date, bool, int]]:
        return [(i + 1, d, False, 1_000) for i, d in enumerate(dates)]

    muito = _client("Zulu Muito Vencido")
    antigo = _client("Yara Vencimento Antigo")
    recente = _client("Xuxa Vencimento Recente")
    incorretos = _client("Walter Incorretos")
    pendentes = _client("Vera Pendentes")
    nome_b = _client("Bruno Empate")
    nome_a = _client("Aline Empate")
    limpo = _client("Limpo Sem Pendências")
    cancelado = _client("Cancelado Ignorado")
    clients = [
        muito,
        antigo,
        recente,
        incorretos,
        pendentes,
        nome_b,
        nome_a,
        limpo,
        cancelado,
    ]
    documents = [
        _document(incorretos.id, "incorrect_incomplete"),
        _document(pendentes.id, "pending"),
        _document(pendentes.id, "pending"),
        _document(nome_b.id, "pending"),
        _document(nome_a.id, "pending"),
        _document(limpo.id, "received_regular"),
    ]
    contracts = [
        _contract(
            muito.id,
            installments=overdue(
                date(2026, 11, 20), date(2026, 11, 21), date(2026, 11, 22)
            ),
        ),
        _contract(antigo.id, installments=overdue(date(2026, 8, 1))),
        _contract(recente.id, installments=overdue(date(2026, 11, 15))),
        _contract(
            cancelado.id, status="cancelled", installments=overdue(date(2026, 1, 1))
        ),
    ]
    await _persist(seed, clients, documents, contracts)

    async with get_session_factory()() as session:
        found = await SqlAlchemyOverviewRepository(session).attention(
            as_of=AS_OF, limit=500
        )

    # O banco de integração é compartilhado: compara só as pastas deste teste.
    seeded = {client.id for client in clients}
    items = [item for item in found if item.client_id in seeded]
    assert [item.display_name for item in items] == [
        "Zulu Muito Vencido",
        "Yara Vencimento Antigo",
        "Xuxa Vencimento Recente",
        "Walter Incorretos",
        "Vera Pendentes",
        "Aline Empate",
        "Bruno Empate",
    ]
    first = items[0]
    assert first.overdue_installments == 3
    assert first.oldest_overdue_due_date == date(2026, 11, 20)
    assert first.overdue_amount_cents == 3_000
    assert items[3].incorrect_documents == 1
    assert items[3].oldest_overdue_due_date is None
    assert items[4].pending_documents == 2


async def test_attention_respects_limit(seed: Seed) -> None:
    clients = [_client(f"Cliente Limite {index:02d}") for index in range(10)]
    documents = [_document(client.id, "pending") for client in clients]
    await _persist(seed, clients, documents)

    async with get_session_factory()() as session:
        items = await SqlAlchemyOverviewRepository(session).attention(
            as_of=AS_OF, limit=8
        )

    assert len(items) == 8


async def test_upcoming_window_includes_boundaries_and_skips_paid_and_cancelled(
    seed: Seed,
) -> None:
    ana = _client("Ana Janela")
    end = AS_OF + timedelta(days=30)
    contracts = [
        _contract(
            ana.id,
            installments=[
                (1, AS_OF - timedelta(days=1), False, 100),  # vencida: fora
                (2, AS_OF, False, 200),  # limite inferior: dentro
                (3, end, False, 300),  # limite superior: dentro
                (4, end + timedelta(days=1), False, 400),  # fora
                (5, AS_OF + timedelta(days=5), True, 500),  # paga: fora
            ],
        ),
        _contract(
            ana.id,
            status="cancelled",
            installments=[(1, AS_OF + timedelta(days=2), False, 600)],
        ),
    ]
    await _persist(seed, [ana], contracts=contracts)

    async with get_session_factory()() as session:
        items = await SqlAlchemyOverviewRepository(session).upcoming_installments(
            start=AS_OF, end=end, limit=8
        )

    assert [(item.number, item.amount_cents) for item in items] == [(2, 200), (3, 300)]
    assert items[0].installment_count == 5
    assert items[0].display_name == "Ana Janela"
    assert items[0].client_id == ana.id
    assert items[0].contract_id == contracts[0].id


async def test_upcoming_respects_limit_and_orders_by_due_date_then_number(
    seed: Seed,
) -> None:
    ana = _client("Ana Ordem")
    installments = [
        (number, AS_OF + timedelta(days=number), False, 100 + number)
        for number in range(10, 0, -1)
    ]
    await _persist(
        seed, [ana], contracts=[_contract(ana.id, installments=installments)]
    )

    async with get_session_factory()() as session:
        items = await SqlAlchemyOverviewRepository(session).upcoming_installments(
            start=AS_OF, end=AS_OF + timedelta(days=30), limit=8
        )

    assert [item.number for item in items] == list(range(1, 9))


async def test_recent_clients_order_limit_and_use_case_audit(seed: Seed) -> None:
    base = datetime(2030, 1, 1, tzinfo=UTC)
    clients = [
        _client(f"Cliente Recente {index}", base + timedelta(hours=index))
        for index in range(7)
    ]
    await _persist(seed, clients)

    async with get_session_factory()() as session:
        use_case = GetOverviewUseCase(
            overview=SqlAlchemyOverviewRepository(session),
            audit=RecordAuditEventUseCase(
                events=SqlAlchemyAuditEventRepository(session)
            ),
            transaction=SqlAlchemyTransaction(session),
        )
        overview = await use_case.execute(actor_user_id=seed.owner_id, as_of=AS_OF)

    assert [item.display_name for item in overview.recent_clients] == [
        f"Cliente Recente {index}" for index in range(6, 1, -1)
    ]
    assert overview.recent_clients[0].updated_at == base + timedelta(hours=6)

    async with get_session_factory()() as session:
        events = await SqlAlchemyAuditEventRepository(session).list_recent(
            limit=10, before=None, action=None, result=None
        )
    mine = [event for event in events if event.actor_user_id == seed.owner_id]
    assert len(mine) == 1
    assert mine[0].resource_id is None


async def test_client_situations_only_for_the_requested_clients(seed: Seed) -> None:
    late = _client("Lia Situação Sintética")
    pending = _client("Rui Situação Sintético")
    fine = _client("Teo Situação Sintético")
    other_late = _client("Uma Situação Sintética")
    documents = [
        _document(pending.id, "pending"),
        _document(fine.id, "received_regular"),
    ]
    contracts = [
        _contract(
            late.id,
            installments=[(1, date(2026, 10, 1), False, 50_000)],
        ),
        _contract(
            other_late.id,
            installments=[(1, date(2026, 10, 1), False, 70_000)],
        ),
    ]
    await _persist(seed, [late, pending, fine, other_late], documents, contracts)

    async with get_session_factory()() as session:
        items = await SqlAlchemyOverviewRepository(session).client_situations(
            as_of=AS_OF, client_ids=[late.id, pending.id, fine.id]
        )

    by_id = {item.client_id: item for item in items}
    # Quem está em dia e quem não foi pedido não voltam.
    assert set(by_id) == {late.id, pending.id}
    assert by_id[late.id].overdue_installments == 1
    assert by_id[late.id].overdue_amount_cents == 50_000
    assert by_id[late.id].oldest_overdue_due_date == date(2026, 10, 1)
    assert by_id[pending.id].pending_documents == 1
    assert by_id[pending.id].overdue_installments == 0

    async with get_session_factory()() as session:
        assert (
            await SqlAlchemyOverviewRepository(session).client_situations(
                as_of=AS_OF, client_ids=[]
            )
            == []
        )
