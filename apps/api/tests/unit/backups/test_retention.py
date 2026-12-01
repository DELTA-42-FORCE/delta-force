"""Retenção de cópias no HD externo (#117), com volume simulado e dados fictícios."""

import json
import os
import secrets
import struct
from pathlib import Path

import pytest

from crm_api.infrastructure.backups.container import encrypt_payload
from crm_api.infrastructure.backups.retention import (
    BACKUPS_TO_KEEP,
    prune_older_backups,
)

from .test_publisher import FakeInspector

_PREFIX = struct.Struct(">8sI")


@pytest.fixture(scope="module")
def template(tmp_path_factory) -> bytes:
    """Uma cópia cifrada real, base para variar só a data do cabeçalho."""
    directory = tmp_path_factory.mktemp("retention-template")
    payload = directory / "payload.tar"
    payload.write_bytes(b"synthetic retention payload")
    target = directory / "template.dfcrmbak"
    encrypt_payload(
        payload_path=payload,
        destination_path=target,
        passphrase="synthetic retention passphrase",
        app_version="0.1.0",
        created_at="2026-09-01T12:00:00Z",
        schema_revision="synthetic-revision",
    )
    return target.read_bytes()


def write_copy(directory: Path, template: bytes, created_at: str) -> Path:
    """Grava uma cópia do app com outra data no cabeçalho (sem decifrar)."""
    magic, length = _PREFIX.unpack_from(template)
    header_start = _PREFIX.size
    header_end = header_start + length
    header = json.loads(template[header_start:header_end])
    header["created_at"] = created_at
    encoded = json.dumps(
        header, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    ).encode("utf-8")
    body = template[header_end:]
    path = directory / f"backup-{secrets.token_hex(16)}.dfcrmbak"
    path.write_bytes(_PREFIX.pack(magic, len(encoded)) + encoded + body)
    return path


def prune(directory: Path, kept: Path, **overrides):
    arguments = {
        "destination_directory": directory,
        "expected_data_volume_id": "data-volume",
        "expected_volume_id": "usb-volume",
        "kept_filename": kept.name,
        "inspector": FakeInspector(directory),
    }
    arguments.update(overrides)
    return prune_older_backups(**arguments)


def test_keeps_the_new_copy_and_the_most_recent_previous_one(tmp_path, template):
    oldest = write_copy(tmp_path, template, "2026-09-01T12:00:00Z")
    older = write_copy(tmp_path, template, "2026-10-01T12:00:00Z")
    previous = write_copy(tmp_path, template, "2026-11-01T12:00:00Z")
    new = write_copy(tmp_path, template, "2026-12-01T12:00:00Z")

    result = prune(tmp_path, new)

    assert BACKUPS_TO_KEEP == 2
    assert result.removed == 2
    assert result.completed is True
    assert sorted(p.name for p in tmp_path.iterdir()) == sorted(
        [previous.name, new.name]
    )
    assert not oldest.exists() and not older.exists()


def test_never_removes_the_new_copy_even_if_another_looks_newer(tmp_path, template):
    future = write_copy(tmp_path, template, "2030-01-01T00:00:00Z")
    old = write_copy(tmp_path, template, "2026-01-01T00:00:00Z")
    new = write_copy(tmp_path, template, "2026-12-01T12:00:00Z")

    result = prune(tmp_path, new)

    assert result.removed == 1
    assert new.exists() and future.exists()
    assert not old.exists()


def test_orders_by_real_time_including_fractional_seconds(tmp_path, template):
    # Em texto, "…00.5Z" vem antes de "…00Z"; em tempo, é meio segundo depois.
    later = write_copy(tmp_path, template, "2026-11-01T12:00:00.5Z")
    earlier = write_copy(tmp_path, template, "2026-11-01T12:00:00Z")
    new = write_copy(tmp_path, template, "2026-12-01T12:00:00Z")

    prune(tmp_path, new)

    assert later.exists() and new.exists()
    assert not earlier.exists()


def test_leaves_alone_everything_the_app_did_not_create(tmp_path, template):
    new = write_copy(tmp_path, template, "2026-12-01T12:00:00Z")
    write_copy(tmp_path, template, "2026-11-01T12:00:00Z")
    old = write_copy(tmp_path, template, "2026-10-01T12:00:00Z")
    foreign = {
        "foto-do-cliente.jpg": b"jpeg",
        "backup-manual.dfcrmbak": template,
        f"backup-{'A' * 32}.dfcrmbak": template,
        f".delta-force-{'0' * 32}.partial": template,
        f"backup-{'1' * 32}.dfcrmbak": b"not a DFCRMBK1 container",
    }
    for name, content in foreign.items():
        (tmp_path / name).write_bytes(content)
    (tmp_path / f"backup-{'2' * 32}.dfcrmbak").mkdir()

    result = prune(tmp_path, new)

    assert result.removed == 1 and result.completed is True
    assert not old.exists()
    for name in foreign:
        assert (tmp_path / name).exists(), name
    assert (tmp_path / f"backup-{'2' * 32}.dfcrmbak").is_dir()


@pytest.mark.skipif(os.name == "nt", reason="links simbólicos exigem privilégio")
def test_does_not_follow_or_remove_links(tmp_path, template):
    outside = tmp_path / "outside"
    outside.mkdir()
    target = write_copy(outside, template, "2026-01-01T00:00:00Z")
    disk = tmp_path / "disk"
    disk.mkdir()
    new = write_copy(disk, template, "2026-12-01T12:00:00Z")
    previous = write_copy(disk, template, "2026-11-01T12:00:00Z")
    link = disk / f"backup-{'3' * 32}.dfcrmbak"
    link.symlink_to(target)

    result = prune(disk, new)

    assert result.removed == 0
    assert link.is_symlink() and target.exists() and previous.exists()


def test_does_nothing_when_the_new_copy_is_not_in_place(tmp_path, template):
    old = write_copy(tmp_path, template, "2026-01-01T00:00:00Z")
    write_copy(tmp_path, template, "2026-02-01T00:00:00Z")
    missing = tmp_path / f"backup-{'4' * 32}.dfcrmbak"

    result = prune(tmp_path, missing)

    assert result.removed == 0 and result.completed is False
    assert old.exists()


def test_does_nothing_when_the_volume_changed(tmp_path, template):
    old = write_copy(tmp_path, template, "2026-01-01T00:00:00Z")
    write_copy(tmp_path, template, "2026-02-01T00:00:00Z")
    new = write_copy(tmp_path, template, "2026-12-01T12:00:00Z")

    result = prune(tmp_path, new, expected_volume_id="another-usb-volume")

    assert result.removed == 0 and result.completed is False
    assert old.exists()


def test_does_nothing_on_the_data_volume(tmp_path, template):
    old = write_copy(tmp_path, template, "2026-01-01T00:00:00Z")
    write_copy(tmp_path, template, "2026-02-01T00:00:00Z")
    new = write_copy(tmp_path, template, "2026-12-01T12:00:00Z")

    result = prune(tmp_path, new, expected_data_volume_id="usb-volume")

    assert result.removed == 0 and result.completed is False
    assert old.exists()


def test_reports_a_partial_cleanup_when_a_removal_fails(
    tmp_path, template, monkeypatch
):
    stuck = write_copy(tmp_path, template, "2026-01-01T00:00:00Z")
    removable = write_copy(tmp_path, template, "2026-02-01T00:00:00Z")
    write_copy(tmp_path, template, "2026-11-01T00:00:00Z")
    new = write_copy(tmp_path, template, "2026-12-01T12:00:00Z")
    original_unlink = Path.unlink

    def unlink(self, *args, **kwargs):
        if self == stuck:
            raise PermissionError("synthetic locked file")
        return original_unlink(self, *args, **kwargs)

    monkeypatch.setattr(Path, "unlink", unlink)

    result = prune(tmp_path, new)

    assert result.removed == 1 and result.completed is False
    assert stuck.exists() and not removable.exists() and new.exists()


def test_rejects_a_kept_name_the_app_would_not_create(tmp_path, template):
    old = write_copy(tmp_path, template, "2026-01-01T00:00:00Z")
    write_copy(tmp_path, template, "2026-02-01T00:00:00Z")
    odd = tmp_path / "copia-renomeada.dfcrmbak"
    odd.write_bytes(template)

    result = prune(tmp_path, odd)

    assert result.removed == 0 and result.completed is False
    assert old.exists()
