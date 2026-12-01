import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'

import type { ClientFolder } from '../clients/clientsApi'
import type { DownloadedFile } from '../lib/apiClient'
import { saveDownloadedFile } from '../lib/download'
import { formatLocalDate } from '../lib/format'
import type { DocumentOpenLocation } from '../lib/desktopShell'
import {
  describeAttachFailure,
  describeExportFailure,
  describeMediaType,
  describeOpenFailure,
  describeStatusUpdateFailure,
} from './documentMessages'
import type {
  ClientDocument,
  ClientDocumentPage,
  DocumentAnnotations,
  DocumentCursor,
  DocumentStatus,
} from './documentsApi'
import {
  DOCUMENT_STATUS_LABEL,
  DOCUMENT_STATUS_STAMP,
  NO_STATUS_LABEL,
} from './documentStatus'

interface ClientDocumentsPanelProps {
  folder: ClientFolder
  loadPage: (cursor: DocumentCursor | null) => Promise<ClientDocumentPage>
  attachDocument: (input: {
    file: File
    annotations: DocumentAnnotations
  }) => Promise<ClientDocument>
  exportDocument: (document: ClientDocument) => Promise<DownloadedFile>
  openDocument: (document: ClientDocument) => Promise<DocumentOpenLocation>
  updateStatus: (
    document: ClientDocument,
    status: DocumentStatus | null,
  ) => Promise<ClientDocument>
  onBack?: () => void
  /** Dentro da pasta do cliente: sem cabeçalho próprio nem "Voltar". */
  embedded?: boolean
  /** Leva o foco ao seletor de arquivo assim que o painel abre. */
  focusAttach?: boolean
  /** Avisa quem contém o painel que a pasta mudou (contagens, situação). */
  onChanged?: () => void
  /** Abre a tela de e-mails com este cliente já marcado para receber. */
  onRequestByEmail?: (status: 'pending' | 'incorrect_incomplete') => void
}

export function ClientDocumentsPanel({
  folder,
  loadPage,
  attachDocument,
  exportDocument,
  openDocument,
  updateStatus,
  onBack,
  embedded = false,
  focusAttach = false,
  onChanged,
  onRequestByEmail,
}: ClientDocumentsPanelProps) {
  const [documents, setDocuments] = useState<ClientDocument[]>([])
  const [nextCursor, setNextCursor] = useState<DocumentCursor | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [moreState, setMoreState] = useState<'idle' | 'loading' | 'error'>(
    'idle',
  )
  const [loadSequence, setLoadSequence] = useState(0)
  const [attachState, setAttachState] = useState<'idle' | 'sending'>('idle')
  const [attachError, setAttachError] = useState<string | null>(null)
  const [attachNotice, setAttachNotice] = useState<string | null>(null)
  const [exportError, setExportError] = useState<string | null>(null)
  const [exportingId, setExportingId] = useState<string | null>(null)
  const [openError, setOpenError] = useState<string | null>(null)
  const [openNotice, setOpenNotice] = useState<string | null>(null)
  const [openingId, setOpeningId] = useState<string | null>(null)
  const [statusUpdatingId, setStatusUpdatingId] = useState<string | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [statusNotice, setStatusNotice] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('')
  const [notes, setNotes] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const initialRequestRef = useRef<{
    key: string
    request: Promise<ClientDocumentPage>
  } | null>(null)

  useEffect(() => {
    let active = true
    const requestKey = `${folder.id}:${loadSequence}`
    const cachedRequest = initialRequestRef.current
    const request =
      cachedRequest?.key === requestKey ? cachedRequest.request : loadPage(null)
    initialRequestRef.current = { key: requestKey, request }

    void request
      .then((page) => {
        if (!active) return
        setDocuments(page.items)
        setNextCursor(page.nextCursor)
        setState('ready')
      })
      .catch(() => {
        if (active) setState('error')
      })

    return () => {
      active = false
    }
  }, [folder.id, loadPage, loadSequence])

  const refresh = useCallback(() => {
    initialRequestRef.current = null
    setDocuments([])
    setNextCursor(null)
    setMoreState('idle')
    setState('loading')
    setLoadSequence((current) => current + 1)
  }, [])

  const loadMore = useCallback(async () => {
    if (nextCursor === null || moreState === 'loading') return
    setMoreState('loading')
    try {
      const page = await loadPage(nextCursor)
      setDocuments((current) => [...current, ...page.items])
      setNextCursor(page.nextCursor)
      setMoreState('idle')
    } catch {
      setMoreState('error')
    }
  }, [loadPage, moreState, nextCursor])

  async function handleAttach(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAttachError(null)
    setAttachNotice(null)

    const file = fileInputRef.current?.files?.[0]
    if (file === undefined) {
      setAttachError('Escolha um arquivo PDF ou JPEG para anexar.')
      return
    }

    setAttachState('sending')
    try {
      const stored = await attachDocument({
        file,
        annotations: { title, category, notes },
      })
      setAttachNotice(`"${stored.original_filename}" foi anexado à pasta.`)
      onChanged?.()
      setTitle('')
      setCategory('')
      setNotes('')
      if (fileInputRef.current !== null) fileInputRef.current.value = ''
      refresh()
    } catch (error) {
      setAttachError(describeAttachFailure(error))
    } finally {
      setAttachState('idle')
    }
  }

  async function handleExport(item: ClientDocument) {
    setExportError(null)
    setExportingId(item.id)
    try {
      saveDownloadedFile(await exportDocument(item), item.original_filename)
    } catch (error) {
      setExportError(describeExportFailure(error))
    } finally {
      setExportingId(null)
    }
  }

  async function handleOpen(item: ClientDocument) {
    setOpenError(null)
    setOpenNotice(null)
    setOpeningId(item.id)
    try {
      const location = await openDocument(item)
      setOpenNotice(
        location === 'desktop-app'
          ? 'Abrindo o documento no aplicativo padrão do Windows.'
          : 'O documento foi aberto em uma nova aba para consulta.',
      )
    } catch (error) {
      setOpenError(describeOpenFailure(error))
    } finally {
      setOpeningId(null)
    }
  }

  async function handleStatusChange(
    item: ClientDocument,
    status: DocumentStatus | null,
  ) {
    setStatusError(null)
    setStatusNotice(null)
    setStatusUpdatingId(item.id)
    try {
      const updated = await updateStatus(item, status)
      setDocuments((current) =>
        current.map((document) =>
          document.id === updated.id ? updated : document,
        ),
      )
      setStatusNotice(
        `Situação de "${updated.title ?? updated.original_filename}" atualizada.`,
      )
      onChanged?.()
    } catch (error) {
      setStatusError(describeStatusUpdateFailure(error))
    } finally {
      setStatusUpdatingId(null)
    }
  }

  // Dentro da pasta, com documentos já listados, o formulário de anexo fica
  // recolhido e abre pelo botão (ou pelo "Anexar documento" do cabeçalho).
  const [formOpen, setFormOpen] = useState(focusAttach)
  const showForm =
    !embedded || formOpen || (state === 'ready' && documents.length === 0)

  useEffect(() => {
    if (focusAttach) {
      setFormOpen(true)
      fileInputRef.current?.focus()
    }
  }, [focusAttach])

  useEffect(() => {
    if (formOpen) fileInputRef.current?.focus()
  }, [formOpen])

  return (
    <section
      className="documents-panel"
      aria-labelledby={embedded ? undefined : 'documents-title'}
      aria-label={embedded ? `Documentos de ${folder.display_name}` : undefined}
    >
      {!embedded && (
        <div className="clients-page__heading">
          <div>
            <h1 id="documents-title">{folder.display_name}</h1>
            <p>
              Anexe PDFs e fotos JPEG desta pasta. Os arquivos ficam neste
              computador, em área privada do CRM.
            </p>
          </div>
          {onBack !== undefined && (
            <button
              className="secondary-button compact-button"
              type="button"
              onClick={onBack}
            >
              Voltar
            </button>
          )}
        </div>
      )}

      {attachNotice !== null && !showForm && (
        <p className="feedback feedback--success" role="status">
          {attachNotice}
        </p>
      )}

      {showForm && (
        <form
          className="document-form"
          onSubmit={(event) => void handleAttach(event)}
        >
          <div className="document-form__row">
            <label htmlFor="document-file">Arquivo (PDF ou JPEG)</label>
            <input
              id="document-file"
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
            />
          </div>

          <div className="document-form__row">
            <label htmlFor="document-title">Título (opcional)</label>
            <input
              id="document-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Ex.: contrato assinado"
            />
          </div>

          <div className="document-form__row">
            <label htmlFor="document-category">Categoria (opcional)</label>
            <input
              id="document-category"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="Ex.: Identidade, Endereço, Contrato"
            />
          </div>

          <div className="document-form__row">
            <label htmlFor="document-notes">Observação (opcional)</label>
            <textarea
              id="document-notes"
              value={notes}
              rows={2}
              onChange={(event) => setNotes(event.target.value)}
            />
          </div>

          <div className="document-form__actions">
            {embedded && documents.length > 0 && (
              <button
                className="secondary-button compact-button"
                type="button"
                disabled={attachState === 'sending'}
                onClick={() => setFormOpen(false)}
              >
                Cancelar
              </button>
            )}
            <button
              className="primary-button compact-button"
              type="submit"
              disabled={attachState === 'sending'}
            >
              {attachState === 'sending' ? 'Guardando…' : 'Guardar documento'}
            </button>
          </div>

          {attachError !== null && (
            <p className="feedback feedback--error" role="alert">
              {attachError}
            </p>
          )}
          {attachNotice !== null && (
            <p className="feedback feedback--success" role="status">
              {attachNotice}
            </p>
          )}
        </form>
      )}

      <div className="activity-card" aria-live="polite">
        {state === 'loading' && (
          <div className="activity-state" aria-busy="true">
            <span className="loader" aria-hidden="true" />
            <p>Carregando documentos…</p>
          </div>
        )}

        {state === 'error' && (
          <div className="activity-state">
            <p role="alert">
              Não foi possível consultar os documentos desta pasta agora.
            </p>
            <button
              className="secondary-button"
              type="button"
              onClick={refresh}
            >
              Tentar novamente
            </button>
          </div>
        )}

        {state === 'ready' && documents.length === 0 && (
          <div className="activity-state">
            <span className="activity-state__icon" aria-hidden="true">
              ▤
            </span>
            <p>Nenhum documento anexado a esta pasta ainda.</p>
          </div>
        )}

        {state === 'ready' && documents.length > 0 && (
          <>
            {openNotice !== null && (
              <p className="feedback feedback--success" role="status">
                {openNotice}
              </p>
            )}
            {openError !== null && (
              <p className="feedback feedback--error" role="alert">
                {openError}
              </p>
            )}
            {exportError !== null && (
              <p className="feedback feedback--error" role="alert">
                {exportError}
              </p>
            )}
            {statusNotice !== null && (
              <p className="feedback feedback--success" role="status">
                {statusNotice}
              </p>
            )}
            {statusError !== null && (
              <p className="feedback feedback--error" role="alert">
                {statusError}
              </p>
            )}
            <ul className="documents-list">
              {documents.map((item) => {
                const displayName = item.title ?? item.original_filename
                const needsAttention =
                  item.status === 'pending' ||
                  item.status === 'incorrect_incomplete'
                return (
                  <li
                    className={`documents-list__item${needsAttention ? ' documents-list__item--attention' : ''}`}
                    key={item.id}
                  >
                    <div className="documents-list__info">
                      <span className="documents-list__title">
                        <strong>{displayName}</strong>
                        {item.status !== null && (
                          <span className={`stamp stamp--${item.status}`}>
                            {DOCUMENT_STATUS_STAMP[item.status]}
                          </span>
                        )}
                      </span>
                      <small>
                        {describeMediaType(item.media_type)} · anexado em{' '}
                        {formatLocalDate(item.stored_at)}
                        {item.category !== null && ` · ${item.category}`}
                      </small>
                      {item.notes !== null && (
                        <small className="documents-list__notes">
                          {item.notes}
                        </small>
                      )}
                      {needsAttention && onRequestByEmail !== undefined && (
                        <button
                          className="text-button documents-list__request"
                          type="button"
                          onClick={() =>
                            onRequestByEmail(
                              item.status as 'pending' | 'incorrect_incomplete',
                            )
                          }
                        >
                          Pedir ao cliente por e-mail
                        </button>
                      )}
                    </div>
                    <div className="documents-list__actions">
                      <label className="documents-list__status">
                        <span>
                          {statusUpdatingId === item.id
                            ? 'Salvando…'
                            : 'Situação'}
                        </span>
                        <select
                          aria-label={`Situação de ${displayName}`}
                          value={item.status ?? ''}
                          disabled={statusUpdatingId !== null}
                          onChange={(event) =>
                            void handleStatusChange(
                              item,
                              event.target.value === ''
                                ? null
                                : (event.target.value as DocumentStatus),
                            )
                          }
                        >
                          <option value="">{NO_STATUS_LABEL}</option>
                          <option value="received_regular">
                            {DOCUMENT_STATUS_LABEL.received_regular}
                          </option>
                          <option value="pending">
                            {DOCUMENT_STATUS_LABEL.pending}
                          </option>
                          <option value="incorrect_incomplete">
                            {DOCUMENT_STATUS_LABEL.incorrect_incomplete}
                          </option>
                        </select>
                      </label>
                      <button
                        className="text-button"
                        type="button"
                        disabled={openingId === item.id}
                        onClick={() => void handleOpen(item)}
                      >
                        {openingId === item.id ? 'Abrindo…' : 'Abrir'}
                      </button>
                      <button
                        className="text-button"
                        type="button"
                        disabled={exportingId === item.id}
                        onClick={() => void handleExport(item)}
                      >
                        {exportingId === item.id
                          ? 'Salvando cópia…'
                          : 'Salvar cópia'}
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
            {(nextCursor !== null || moreState === 'error') && (
              <div className="clients-page__more">
                {moreState === 'error' && (
                  <p role="alert">Não foi possível carregar mais documentos.</p>
                )}
                <button
                  className="secondary-button"
                  type="button"
                  disabled={moreState === 'loading'}
                  onClick={() => void loadMore()}
                >
                  {moreState === 'loading'
                    ? 'Carregando…'
                    : moreState === 'error'
                      ? 'Tentar carregar novamente'
                      : 'Carregar mais'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
