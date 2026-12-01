"""Concorrência de transações no SQLite local (ADR 0003).

A interface abre várias consultas ao mesmo tempo (por exemplo, a tela de
e-mails busca remetente, modelos, candidatos e histórico juntos) e quase toda
consulta também grava um evento de auditoria. Uma transação que lê antes de
escrever não pode falhar com ``database is locked`` só porque outra requisição
gravou no meio do caminho.
"""

import asyncio
from pathlib import Path

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine, async_sessionmaker

from crm_api.infrastructure.database import create_database_engine


async def _prepare(engine: AsyncEngine) -> None:
    async with engine.begin() as connection:
        await connection.execute(
            text("CREATE TABLE events (id INTEGER PRIMARY KEY, origin TEXT)")
        )


async def test_read_then_write_survives_a_concurrent_commit(tmp_path: Path) -> None:
    engine = create_database_engine(
        f"sqlite+aiosqlite:///{(tmp_path / 'concurrency.sqlite3').as_posix()}"
    )
    try:
        await _prepare(engine)
        sessions = async_sessionmaker(engine, expire_on_commit=False)
        first_has_read = asyncio.Event()

        async def read_then_audit() -> None:
            async with sessions() as session, session.begin():
                await session.execute(text("SELECT count(*) FROM events"))
                first_has_read.set()
                # Dá tempo para a outra requisição tentar gravar enquanto esta
                # transação ainda está aberta, como acontece entre a consulta e
                # o registro de auditoria de uma rota.
                await asyncio.sleep(0.2)
                await session.execute(
                    text("INSERT INTO events (origin) VALUES ('read_then_audit')")
                )

        async def concurrent_write() -> None:
            await first_has_read.wait()
            async with sessions() as session, session.begin():
                await session.execute(
                    text("INSERT INTO events (origin) VALUES ('concurrent_write')")
                )

        await asyncio.gather(read_then_audit(), concurrent_write())

        async with engine.connect() as connection:
            origins = (
                await connection.execute(text("SELECT origin FROM events ORDER BY id"))
            ).scalars()
            assert sorted(origins) == ["concurrent_write", "read_then_audit"]
    finally:
        await engine.dispose()


async def test_many_simultaneous_audited_reads_all_succeed(tmp_path: Path) -> None:
    engine = create_database_engine(
        f"sqlite+aiosqlite:///{(tmp_path / 'burst.sqlite3').as_posix()}"
    )
    try:
        await _prepare(engine)
        sessions = async_sessionmaker(engine, expire_on_commit=False)

        async def audited_read(index: int) -> None:
            async with sessions() as session, session.begin():
                await session.execute(text("SELECT count(*) FROM events"))
                await asyncio.sleep(0.01)
                await session.execute(
                    text("INSERT INTO events (origin) VALUES (:origin)"),
                    {"origin": f"read-{index}"},
                )

        await asyncio.gather(*(audited_read(index) for index in range(12)))

        async with engine.connect() as connection:
            total = (
                await connection.execute(text("SELECT count(*) FROM events"))
            ).scalar_one()
            assert total == 12
    finally:
        await engine.dispose()
