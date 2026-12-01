"""Entidades imutáveis da trilha de auditoria."""

from dataclasses import dataclass
from datetime import datetime
from enum import StrEnum
from types import MappingProxyType
from typing import Mapping
from uuid import UUID


class AuditActorKind(StrEnum):
    """Origem identificada, ou não, de uma ação auditada."""

    AUTHENTICATED = "authenticated"
    ANONYMOUS = "anonymous"


class AuditResult(StrEnum):
    """Resultado observado para uma ação auditada."""

    SUCCESS = "success"
    DENIED = "denied"
    FAILURE = "failure"


class AuditAction(StrEnum):
    """Catálogo fechado das ações já implementadas no produto."""

    OWNER_SETUP = "auth.owner_setup"
    LOGIN = "auth.login"
    OWNER_PROFILE_VIEW = "auth.owner_profile_view"
    LOGOUT = "auth.logout"
    ACCESS_DENIED = "auth.access_denied"
    AUDIT_LOG_VIEW = "audit.log_view"
    CLIENT_FOLDER_CREATED = "client_folder.created"
    CLIENT_FOLDER_VIEWED = "client_folder.viewed"
    CLIENT_FOLDER_UPDATED = "client_folder.updated"
    CLIENT_FOLDER_PROFILE_EXPORTED = "client_folder.profile_exported"
    DOCUMENT_STORED = "document.stored"
    DOCUMENT_VIEWED = "document.viewed"
    DOCUMENT_EXPORTED = "document.exported"
    DOCUMENT_STATUS_UPDATED = "document.status_updated"
    MESSAGE_TEMPLATE_CREATED = "message_template.created"
    MESSAGE_TEMPLATE_UPDATED = "message_template.updated"
    MESSAGE_TEMPLATE_DELETED = "message_template.deleted"
    RECIPIENT_CANDIDATES_VIEWED = "recipient_candidates.viewed"
    EMAIL_SENDER_SETTINGS_UPDATED = "email_sender_settings.updated"
    EMAIL_SENDER_SETTINGS_VIEWED = "email_sender_settings.viewed"
    EMAIL_BATCH_STARTED = "email_dispatch.batch_started"
    EMAIL_BATCH_COMPLETED = "email_dispatch.batch_completed"
    EMAIL_BATCH_FAILED = "email_dispatch.batch_failed"
    EMAIL_DISPATCH_HISTORY_VIEWED = "email_dispatch.history_viewed"
    LEGACY_IMPORT_COMPLETED = "legacy_import.completed"
    CONTRACT_CREATED = "contract.created"
    CONTRACT_VIEWED = "contract.viewed"
    CONTRACT_INSTALLMENT_PAID = "contract.installment_paid"
    CONTRACT_CANCELLED = "contract.cancelled"
    BACKUP_CREATED = "backup.created"
    BACKUP_RESTORE_REVIEWED = "backup.restore_reviewed"
    BACKUP_RESTORE_AUTHORIZED = "backup.restore_authorized"
    BACKUP_RESTORE_APPLIED = "backup.restore_applied"
    BACKUP_REMINDER_UPDATED = "backup.reminder_updated"


# Ações que só consultam (abrir, listar, entrar, sair). Elas continuam no
# registro, mas a tela "o que mudou" pede só o resto: criar, alterar, anexar,
# enviar, exportar, pagar, restaurar.
READ_ONLY_AUDIT_ACTIONS: frozenset[AuditAction] = frozenset(
    {
        AuditAction.LOGIN,
        AuditAction.LOGOUT,
        AuditAction.ACCESS_DENIED,
        AuditAction.OWNER_PROFILE_VIEW,
        AuditAction.AUDIT_LOG_VIEW,
        AuditAction.CLIENT_FOLDER_VIEWED,
        AuditAction.DOCUMENT_VIEWED,
        AuditAction.CONTRACT_VIEWED,
        AuditAction.RECIPIENT_CANDIDATES_VIEWED,
        AuditAction.EMAIL_SENDER_SETTINGS_VIEWED,
        AuditAction.EMAIL_DISPATCH_HISTORY_VIEWED,
    }
)


class AuditResourceType(StrEnum):
    """Catálogo fechado dos recursos auditáveis já implementados."""

    OWNER_ACCOUNT = "owner_account"
    SESSION = "session"
    ROUTE = "route"
    AUDIT_LOG = "audit_log"
    CLIENT_FOLDER = "client_folder"
    DOCUMENT = "document"
    MESSAGE_TEMPLATE = "message_template"
    EMAIL_SENDER_SETTINGS = "email_sender_settings"
    EMAIL_DISPATCH = "email_dispatch"
    LEGACY_IMPORT = "legacy_import"
    CONTRACT = "contract"
    BACKUP = "backup"


@dataclass(frozen=True, slots=True)
class AuditEventCursor:
    """Posição exclusiva e estável na ordenação cronológica do log."""

    occurred_at: datetime
    id: UUID

    def __post_init__(self) -> None:
        if self.occurred_at.tzinfo is None or self.occurred_at.utcoffset() is None:
            raise ValueError("audit cursor timestamp must include a timezone")
        if not isinstance(self.id, UUID):
            raise ValueError("audit cursor id must be a UUID")


@dataclass(frozen=True, slots=True)
class AuditEvent:
    """Registro imutável de uma ação relevante para segurança e LGPD."""

    id: UUID
    occurred_at: datetime
    actor_kind: AuditActorKind
    actor_user_id: UUID | None
    action: AuditAction
    resource_type: AuditResourceType
    resource_id: str | None
    result: AuditResult
    context: Mapping[str, str]

    def __post_init__(self) -> None:
        """Copia e congela o contexto recebido pelo evento."""
        object.__setattr__(self, "context", MappingProxyType(dict(self.context)))
