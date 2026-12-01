"""Retenção das cópias cifradas no HD externo (#117).

Decisão do proprietário (docs/CLIENT_DECISIONS.md): manter as 2 cópias mais
recentes e apagar as anteriores. A limpeza só roda depois de a cópia nova ser
publicada e verificada, no mesmo diretório e volume revalidados, e só remove
arquivos que o próprio aplicativo cria: nome ``backup-<32 hex>.dfcrmbak``,
arquivo comum (sem link nem ponto de reanálise) e cabeçalho DFCRMBK1 válido.
Uma falha aqui nunca invalida a cópia que acabou de ser gravada.
"""

from __future__ import annotations

import os
import re
import stat
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path

from crm_api.infrastructure.backups.container import (
    BackupContainerError,
    read_backup_header,
)
from crm_api.infrastructure.backups.windows_volume import (
    UnsafeBackupDestinationError,
    WindowsVolumeInspector,
)

BACKUPS_TO_KEEP = 2

_APP_BACKUP_NAME = re.compile(r"^backup-[0-9a-f]{32}\.dfcrmbak$")
_REPARSE_POINT = getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400)


@dataclass(frozen=True, slots=True)
class RetentionResult:
    """Quantas cópias antigas saíram e se a limpeza terminou sem erro."""

    removed: int
    completed: bool


@dataclass(frozen=True, slots=True)
class _Candidate:
    path: Path
    created_at: datetime
    identity: tuple[int, int]


def prune_older_backups(
    *,
    destination_directory: Path,
    expected_data_volume_id: str,
    expected_volume_id: str,
    kept_filename: str,
    inspector: WindowsVolumeInspector,
    keep: int = BACKUPS_TO_KEEP,
) -> RetentionResult:
    """Mantém ``keep`` cópias (a recém-publicada e as mais novas) e remove o resto."""
    if keep < 1 or not _APP_BACKUP_NAME.fullmatch(kept_filename):
        return RetentionResult(removed=0, completed=False)
    try:
        with inspector.open_directory(
            destination_directory,
            expected_data_volume_id=expected_data_volume_id,
        ) as volume:
            if volume.identity.volume_id != expected_volume_id:
                return RetentionResult(removed=0, completed=False)
            directory = volume.identity.canonical_directory
            if _app_backup(directory / kept_filename) is None:
                # Sem a cópia nova íntegra no lugar, nada antigo é apagado.
                return RetentionResult(removed=0, completed=False)
            candidates = _older_app_backups(directory, kept_filename)
            candidates.sort(key=lambda item: item.created_at, reverse=True)
            removed = 0
            completed = True
            # A recém-publicada ocupa uma das vagas; as demais vão às mais novas.
            other_slots = keep - 1
            for candidate in candidates[other_slots:]:
                outcome = _unlink_if_unchanged(candidate)
                if outcome == "removed":
                    removed += 1
                elif outcome == "failed":
                    completed = False
            return RetentionResult(removed=removed, completed=completed)
    except (UnsafeBackupDestinationError, OSError, ValueError):
        return RetentionResult(removed=0, completed=False)


def _older_app_backups(directory: Path, kept_filename: str) -> list[_Candidate]:
    candidates: list[_Candidate] = []
    with os.scandir(directory) as entries:
        for entry in entries:
            if entry.name == kept_filename or not _APP_BACKUP_NAME.fullmatch(
                entry.name
            ):
                continue
            candidate = _app_backup(Path(entry.path))
            if candidate is not None:
                candidates.append(candidate)
    return candidates


def _app_backup(path: Path) -> _Candidate | None:
    """Devolve a cópia se for arquivo comum do app com cabeçalho válido."""
    try:
        info = path.stat(follow_symlinks=False)
        if not _is_plain_file(info):
            return None
        header = read_backup_header(path)
        created_at = datetime.fromisoformat(header.created_at.replace("Z", "+00:00"))
    except (OSError, ValueError, BackupContainerError):
        return None
    return _Candidate(
        path=path, created_at=created_at, identity=(info.st_dev, info.st_ino)
    )


def _is_plain_file(info: os.stat_result) -> bool:
    attributes = getattr(info, "st_file_attributes", 0)
    return stat.S_ISREG(info.st_mode) and not attributes & _REPARSE_POINT


def _unlink_if_unchanged(candidate: _Candidate) -> str:
    """Remove só o mesmo arquivo examinado; troca no meio do caminho é recusada."""
    try:
        info = candidate.path.stat(follow_symlinks=False)
        if not _is_plain_file(info) or (info.st_dev, info.st_ino) != candidate.identity:
            return "failed"
        candidate.path.unlink()
        return "removed"
    except FileNotFoundError:
        # Já saiu por outra via: nada a apagar, e não conta como removida aqui.
        return "gone"
    except OSError:
        return "failed"
