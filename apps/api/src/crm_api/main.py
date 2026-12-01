import os
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from starlette.responses import JSONResponse, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import ValidationError
from sqlalchemy.exc import SQLAlchemyError

from crm_api.core.config import get_settings
from crm_api.core.desktop_runtime import DesktopRuntime
from crm_api.application.backups.workflow import DesktopBackupWorkflow
from crm_api.presentation.backups.routes import router as backups_router
from crm_api.presentation.backups.security import BackupOperationMiddleware
from crm_api.infrastructure.database import check_database_connection
from crm_api.presentation.audit.routes import router as audit_router
from crm_api.presentation.auth.routes import router as auth_router
from crm_api.presentation.clients.routes import router as clients_router
from crm_api.presentation.communications.routes import router as communications_router
from crm_api.presentation.contracts.routes import router as contracts_router
from crm_api.presentation.desktop.routes import router as desktop_router
from crm_api.presentation.documents.routes import router as documents_router
from crm_api.presentation.imports.routes import router as imports_router
from crm_api.presentation.overview.routes import router as overview_router
from crm_api.presentation.desktop.security import DesktopCapabilityMiddleware


def create_app(desktop_runtime: DesktopRuntime | None = None) -> FastAPI:
    """Cria a API para desenvolvimento HTTP ou para o shell desktop fechado."""
    app = FastAPI(
        title="Delta Force CRM API",
        version="0.1.0",
        docs_url=None if desktop_runtime is not None else "/docs",
        redoc_url=None if desktop_runtime is not None else "/redoc",
        openapi_url=None if desktop_runtime is not None else "/openapi.json",
    )
    app.state.desktop_runtime = desktop_runtime
    data_directory = os.environ.get("DELTA_FORCE_DATA_DIR")
    app.state.backup_workflow = (
        DesktopBackupWorkflow(Path(data_directory))
        if desktop_runtime is not None and data_directory
        else None
    )
    app.add_middleware(BackupOperationMiddleware)
    app.add_middleware(DesktopCapabilityMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=(
            [desktop_runtime.origin]
            if desktop_runtime is not None
            else get_settings().cors_allowed_origins_list
        ),
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=[
            "Authorization",
            "Content-Type",
            "X-Delta-Desktop-Capability",
            "X-Delta-Document-Filename",
            "X-Delta-Document-Title",
            "X-Delta-Document-Category",
            "X-Delta-Document-Notes",
        ],
        # Sem isto o navegador (e o app Windows, que roda em outra origem)
        # esconde o nome de arquivo sugerido pela ficha e pelas cópias.
        expose_headers=["Content-Disposition"],
    )
    app.include_router(desktop_router)
    app.include_router(auth_router)
    app.include_router(audit_router)
    app.include_router(clients_router)
    app.include_router(contracts_router)
    app.include_router(documents_router)
    app.include_router(communications_router)
    app.include_router(imports_router)
    app.include_router(overview_router)
    app.include_router(backups_router)

    @app.exception_handler(RequestValidationError)
    async def safe_validation(
        request: Request, error: RequestValidationError
    ) -> Response:
        if request.url.path.startswith("/backups"):
            return JSONResponse({"detail": "backup_invalid_input"}, status_code=422)
        # A resposta padrão do FastAPI devolve o valor recebido ("input"), o que
        # ecoaria uma senha recusada no primeiro acesso ou no login. Mantém só
        # o necessário para a interface apontar o campo: tipo, local e mensagem.
        return JSONResponse(
            {
                "detail": [
                    {key: item[key] for key in ("type", "loc", "msg") if key in item}
                    for item in error.errors()
                ]
            },
            status_code=422,
        )

    @app.get("/health", tags=["health"])
    def health_check() -> dict[str, str]:
        """Expõe um sinal simples de disponibilidade para desenvolvimento e CI."""
        return {"status": "ok"}

    @app.get("/health/ready", tags=["health"])
    async def readiness_check() -> dict[str, str]:
        """Confirma que a API consegue se conectar ao banco configurado."""
        try:
            await check_database_connection()
        except (SQLAlchemyError, ValidationError):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="database unavailable",
            ) from None

        return {"status": "ok", "database": "ok"}

    return app


app = create_app()
