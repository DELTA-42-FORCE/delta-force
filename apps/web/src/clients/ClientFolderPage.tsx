import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'

import type { ClientContract } from '../contracts/contractsApi'
import { InstallmentRuler } from '../contracts/InstallmentRuler'
import { DOCUMENT_STATUS_STAMP } from '../documents/documentStatus'
import type {
  ClientDocument,
  ClientDocumentPage,
} from '../documents/documentsApi'
import type { DownloadedFile } from '../lib/apiClient'
import { saveDownloadedFile } from '../lib/download'
import {
  formatBytes,
  formatCivilDate,
  formatDateTime,
  formatLocalDate,
  formatMoney,
  plural,
} from '../lib/format'
import { Icon } from '../ui/Icon'
import { describeProfileExportFailure } from './clientMessages'
import { ClientFolderForm } from './ClientFolderForm'
import type { ClientFolder } from './clientsApi'

export type FolderTab = 'summary' | 'data' | 'documents' | 'contracts'

const TABS: { id: FolderTab; label: string }[] = [
  { id: 'summary', label: 'Resumo' },
  { id: 'data', label: 'Dados' },
  { id: 'documents', label: 'Documentos' },
  { id: 'contracts', label: 'Parcelas' },
]

type FolderInput = {
  display_name: string
  email: string | null
  profile_data: Record<string, string>
}

interface ClientFolderPageProps {
  folderId: string
  initialName: string
  tab: FolderTab
  onTabChange: (tab: FolderTab) => void
  onBack: () => void
  loadFolder: (id: string) => Promise<ClientFolder>
  updateFolder: (id: string, input: FolderInput) => Promise<ClientFolder>
  exportProfile: (folder: ClientFolder) => Promise<DownloadedFile>
  loadSummaryDocuments: () => Promise<ClientDocumentPage>
  loadContracts: () => Promise<ClientContract[]>
  renderDocuments: (
    folder: ClientFolder,
    focusAttach: boolean,
    onChanged: () => void,
  ) => ReactNode
  renderContracts: (folder: ClientFolder, onChanged: () => void) => ReactNode
}

const STATUS_STAMP: Record<string, { label: string; tone: string }> = {
  pending: { label: DOCUMENT_STATUS_STAMP.pending, tone: 'pending' },
  incorrect_incomplete: {
    label: DOCUMENT_STATUS_STAMP.incorrect_incomplete,
    tone: 'incorrect_incomplete',
  },
  received_regular: {
    label: DOCUMENT_STATUS_STAMP.received_regular,
    tone: 'received_regular',
  },
}

function documentName(document: ClientDocument): string {
  return document.title ?? document.original_filename
}

function documentKind(document: ClientDocument): string {
  return document.media_type === 'application/pdf' ? 'PDF' : 'JPEG'
}

function phoneOf(folder: ClientFolder): string | null {
  const entry = Object.entries(folder.profile_data).find(([key]) =>
    /telefone|celular|whatsapp|fone/i.test(key),
  )
  return entry?.[1] ?? null
}

interface TimelineEntry {
  key: string
  at: string
  text: string
  civil: boolean
}

function buildTimeline(
  folder: ClientFolder,
  documents: ClientDocument[],
  contracts: ClientContract[],
): TimelineEntry[] {
  const entries: TimelineEntry[] = [
    {
      key: `folder-${folder.id}`,
      at: folder.created_at,
      text: 'Pasta criada',
      civil: false,
    },
  ]
  for (const document of documents) {
    entries.push({
      key: `doc-${document.id}`,
      at: document.stored_at,
      text: `Documento anexado: ${documentName(document)}`,
      civil: false,
    })
  }
  for (const contract of contracts) {
    entries.push({
      key: `contract-${contract.id}`,
      at: contract.created_at,
      text: 'Contrato cadastrado',
      civil: false,
    })
    for (const installment of contract.installments) {
      if (installment.paid_on !== null) {
        entries.push({
          key: `paid-${installment.id}`,
          at: installment.paid_on,
          text: `Parcela ${installment.number} de ${contract.installment_count} paga`,
          civil: true,
        })
      }
    }
  }
  // Datas civis (pagamentos) não têm hora: ordenam como o início do dia.
  const sortKey = (entry: TimelineEntry) =>
    entry.civil ? `${entry.at}T00:00:00Z` : entry.at
  return entries.sort((a, b) => sortKey(b).localeCompare(sortKey(a)))
}

function ContractSummary({
  contracts,
  onOpenContracts,
}: {
  contracts: ClientContract[]
  onOpenContracts: () => void
}) {
  const contract =
    contracts.find((item) => item.status === 'active') ?? contracts[0]

  if (contract === undefined) {
    return (
      <section className="card" aria-labelledby="summary-contract-title">
        <h2 id="summary-contract-title">Contrato</h2>
        <div className="empty-state">
          <span>Nenhum contrato cadastrado para este cliente.</span>
          <button
            className="secondary-button compact-button"
            type="button"
            onClick={onOpenContracts}
          >
            Cadastrar contrato
          </button>
        </div>
      </section>
    )
  }

  const unpaid = contract.installments
    .filter((item) => item.paid_on === null)
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
  const paid = contract.installments.filter((item) => item.paid_on !== null)
  const paidCents = paid.reduce((sum, item) => sum + item.amount_cents, 0)
  const openCents = unpaid.reduce((sum, item) => sum + item.amount_cents, 0)
  const nextOpen = unpaid[0]

  return (
    <section className="card" aria-labelledby="summary-contract-title">
      <div className="card__head">
        <h2 id="summary-contract-title">Contrato</h2>
        {contract.status === 'cancelled' && <small>cancelado</small>}
        {contract.status === 'paid' && <small>quitado</small>}
      </div>
      {contract.is_overdue && nextOpen !== undefined && (
        <p className="overdue-band" role="status">
          <Icon name="alert" size={18} />
          <span>
            Parcela em atraso desde {formatCivilDate(nextOpen.due_date)}
            <small>
              {formatMoney(nextOpen.amount_cents)} · parcela {nextOpen.number}{' '}
              de {contract.installment_count}
            </small>
          </span>
        </p>
      )}
      <InstallmentRuler contract={contract} showSum={false} />
      <dl className="ledger">
        <div>
          <dt>Valor total</dt>
          <dd>{formatMoney(contract.total_amount_cents)}</dd>
        </div>
        <div>
          <dt>Sinal pago em {formatCivilDate(contract.signal_paid_on)}</dt>
          <dd>{formatMoney(contract.deposit_amount_cents)}</dd>
        </div>
        <div>
          <dt>
            Parcelas pagas ({paid.length} de {contract.installment_count})
          </dt>
          <dd>{formatMoney(paidCents)}</dd>
        </div>
        <div className="ledger__total">
          <dt>Saldo a receber</dt>
          <dd>
            {formatMoney(contract.status === 'cancelled' ? 0 : openCents)}
          </dd>
        </div>
      </dl>
      {!contract.is_overdue &&
        nextOpen !== undefined &&
        contract.status === 'active' && (
          <p className="card__foot">
            Próxima parcela vence em {formatCivilDate(nextOpen.due_date)} (
            {formatMoney(nextOpen.amount_cents)}).
          </p>
        )}
      <button
        className="secondary-button"
        type="button"
        onClick={onOpenContracts}
      >
        {contract.status === 'active' && nextOpen !== undefined
          ? `Registrar pagamento da parcela ${nextOpen.number} de ${contract.installment_count}`
          : 'Ver parcelas'}
      </button>
    </section>
  )
}

function FolderSummary({
  folder,
  loadSummaryDocuments,
  loadContracts,
  onTabChange,
  onAttach,
  onCountsLoaded,
}: {
  folder: ClientFolder
  loadSummaryDocuments: () => Promise<ClientDocumentPage>
  loadContracts: () => Promise<ClientContract[]>
  onTabChange: (tab: FolderTab) => void
  onAttach: () => void
  onCountsLoaded: (documents: number, more: boolean, overdue: boolean) => void
}) {
  const [documents, setDocuments] = useState<ClientDocument[]>([])
  const [hasMoreDocuments, setHasMoreDocuments] = useState(false)
  const [contracts, setContracts] = useState<ClientContract[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([loadSummaryDocuments(), loadContracts()])
      .then(([page, contractList]) => {
        if (!active) return
        setDocuments(page.items)
        setHasMoreDocuments(page.nextCursor !== null)
        setContracts(contractList)
        setState('ready')
        onCountsLoaded(
          page.items.length,
          page.nextCursor !== null,
          contractList.some((item) => item.is_overdue),
        )
      })
      .catch(() => {
        if (active) setState('error')
      })
    return () => {
      active = false
    }
  }, [loadSummaryDocuments, loadContracts, onCountsLoaded, attempt])

  if (state === 'loading') {
    return (
      <div className="card activity-state" aria-busy="true">
        <span className="loader" aria-hidden="true" />
        <p>Abrindo a pasta…</p>
      </div>
    )
  }

  if (state === 'error') {
    return (
      <div className="card activity-state">
        <p role="alert">Não foi possível montar o resumo desta pasta agora.</p>
        <button
          className="secondary-button"
          type="button"
          onClick={() => {
            setState('loading')
            setAttempt((current) => current + 1)
          }}
        >
          Tentar novamente
        </button>
      </div>
    )
  }

  const counts = { pending: 0, incorrect: 0, received: 0, untracked: 0 }
  for (const document of documents) {
    if (document.status === 'pending') counts.pending += 1
    else if (document.status === 'incorrect_incomplete') counts.incorrect += 1
    else if (document.status === 'received_regular') counts.received += 1
    else counts.untracked += 1
  }
  const needsAttention = documents
    .filter(
      (item) =>
        item.status === 'pending' || item.status === 'incorrect_incomplete',
    )
    .sort((a, b) =>
      a.status === b.status
        ? b.stored_at.localeCompare(a.stored_at)
        : a.status === 'incorrect_incomplete'
          ? -1
          : 1,
    )
  const shownDocuments = (
    needsAttention.length > 0 ? needsAttention : documents
  ).slice(0, 5)
  const countParts = [
    counts.received > 0 && plural(counts.received, 'recebido', 'recebidos'),
    counts.pending > 0 && plural(counts.pending, 'pendente', 'pendentes'),
    counts.incorrect > 0 && plural(counts.incorrect, 'incorreto', 'incorretos'),
    counts.untracked > 0 &&
      plural(counts.untracked, 'sem acompanhamento', 'sem acompanhamento'),
  ].filter(Boolean)
  const profileEntries = Object.entries(folder.profile_data).filter(
    ([, value]) => value.trim() !== '',
  )
  const timeline = buildTimeline(folder, documents, contracts).slice(0, 6)

  return (
    <div className="folder-summary">
      <div>
        <section className="card" aria-labelledby="summary-documents-title">
          <div className="card__head">
            <h2 id="summary-documents-title">
              {needsAttention.length > 0
                ? 'Documentos que pedem atenção'
                : 'Documentos'}
            </h2>
            {documents.length > 0 && (
              <button className="text-button" type="button" onClick={onAttach}>
                <Icon name="plus" size={15} />
                Anexar
              </button>
            )}
          </div>
          {documents.length === 0 ? (
            <div className="empty-state">
              <strong>Nenhum documento nesta pasta ainda.</strong>
              <span>
                Anexe PDFs ou fotos JPEG. Eles ficam guardados neste computador.
              </span>
              <button
                className="secondary-button compact-button"
                type="button"
                onClick={onAttach}
              >
                Anexar documento
              </button>
            </div>
          ) : (
            <>
              <ul className="doc-attention ruled-list">
                {shownDocuments.map((document) => {
                  const stamp =
                    document.status === null
                      ? null
                      : STATUS_STAMP[document.status]
                  return (
                    <li key={document.id}>
                      <span className="doc-attention__name">
                        <span>{documentName(document)}</span>
                        <small>
                          {documentKind(document)} ·{' '}
                          {formatBytes(document.byte_size)} · anexado em{' '}
                          {formatLocalDate(document.stored_at)}
                        </small>
                      </span>
                      {stamp === undefined || stamp === null ? (
                        <span className="stamp stamp--none">Sem situação</span>
                      ) : (
                        <span className={`stamp stamp--${stamp.tone}`}>
                          {stamp.label}
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
              <p className="card__foot">
                <button
                  className="text-button"
                  type="button"
                  onClick={() => onTabChange('documents')}
                >
                  Ver {hasMoreDocuments ? 'todos os' : `os ${documents.length}`}{' '}
                  {documents.length === 1 && !hasMoreDocuments
                    ? 'documento'
                    : 'documentos'}
                </button>
                {countParts.length > 0 && ` · ${countParts.join(', ')}`}
              </p>
            </>
          )}
        </section>

        <section className="card" aria-labelledby="summary-data-title">
          <div className="card__head">
            <h2 id="summary-data-title">Dados da pasta</h2>
            <button
              className="text-button"
              type="button"
              onClick={() => onTabChange('data')}
            >
              Editar dados
            </button>
          </div>
          <dl className="key-values ruled-list">
            <div>
              <dt>E-mail</dt>
              <dd>{folder.email ?? '—'}</dd>
            </div>
            {profileEntries.map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {profileEntries.length === 0 && (
            <p className="card__foot">
              Telefone, endereço e outros dados podem ser incluídos quando
              quiser, em Editar dados.
            </p>
          )}
        </section>
      </div>

      <div>
        <ContractSummary
          contracts={contracts}
          onOpenContracts={() => onTabChange('contracts')}
        />
        <section className="card" aria-labelledby="summary-timeline-title">
          <h2 id="summary-timeline-title">Linha do tempo</h2>
          <ol className="timeline ruled-list">
            {timeline.map((entry) => (
              <li key={entry.key}>
                <time dateTime={entry.at}>
                  {entry.civil
                    ? formatCivilDate(entry.at)
                    : formatDateTime(entry.at)}
                </time>
                <span>{entry.text}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}

export function ClientFolderPage({
  folderId,
  initialName,
  tab,
  onTabChange,
  onBack,
  loadFolder,
  updateFolder,
  exportProfile,
  loadSummaryDocuments,
  loadContracts,
  renderDocuments,
  renderContracts,
}: ClientFolderPageProps) {
  const [folder, setFolder] = useState<ClientFolder | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [attempt, setAttempt] = useState(0)
  const [documentCount, setDocumentCount] = useState<string | null>(null)
  const [overdue, setOverdue] = useState(false)
  const [focusAttach, setFocusAttach] = useState(false)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const exportingRef = useRef(false)
  const tabRefs = useRef<Record<FolderTab, HTMLButtonElement | null>>({
    summary: null,
    data: null,
    documents: null,
    contracts: null,
  })

  useEffect(() => {
    let active = true
    loadFolder(folderId)
      .then((value) => {
        if (!active) return
        setFolder(value)
        setState('ready')
      })
      .catch(() => {
        if (active) setState('error')
      })
    return () => {
      active = false
    }
  }, [folderId, loadFolder, attempt])

  // Depois de anexar, mudar situação ou registrar pagamento nas abas, refaz
  // as contagens do cabeçalho (aba Documentos e carimbo de atraso).
  const refreshCounts = useCallback(() => {
    Promise.all([loadSummaryDocuments(), loadContracts()])
      .then(([page, contracts]) => {
        setDocumentCount(
          page.nextCursor !== null
            ? `${page.items.length}+`
            : String(page.items.length),
        )
        setOverdue(contracts.some((item) => item.is_overdue))
      })
      .catch(() => {
        /* O cabeçalho mantém a última contagem conhecida. */
      })
  }, [loadSummaryDocuments, loadContracts])

  const handleCountsLoaded = useCallback(
    (documents: number, more: boolean, isOverdue: boolean) => {
      setDocumentCount(more ? `${documents}+` : String(documents))
      setOverdue(isOverdue)
    },
    [],
  )

  function selectTab(next: FolderTab) {
    setSavedNotice(null)
    if (next !== 'documents') setFocusAttach(false)
    onTabChange(next)
  }

  function handleTabKey(event: KeyboardEvent<HTMLDivElement>) {
    const index = TABS.findIndex((item) => item.id === tab)
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % TABS.length
    if (event.key === 'ArrowLeft')
      nextIndex = (index - 1 + TABS.length) % TABS.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = TABS.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    const next = TABS[nextIndex].id
    selectTab(next)
    tabRefs.current[next]?.focus()
  }

  function openAttach() {
    setFocusAttach(true)
    onTabChange('documents')
  }

  async function handleExport() {
    // Uma ficha por vez: duplo clique não gera dois downloads nem dois
    // registros de auditoria.
    if (folder === null || exportingRef.current) return
    exportingRef.current = true
    setExporting(true)
    setExportError(null)
    try {
      saveDownloadedFile(
        await exportProfile(folder),
        `ficha-cadastral-${folder.display_name}.pdf`,
      )
    } catch (error) {
      setExportError(describeProfileExportFailure(error))
    } finally {
      exportingRef.current = false
      setExporting(false)
    }
  }

  async function handleSave(input: FolderInput) {
    if (folder === null) return
    const updated = await updateFolder(folder.id, input)
    setFolder(updated)
    setSavedNotice('Dados salvos.')
  }

  const name = folder?.display_name ?? initialName
  const phone = folder === null ? null : phoneOf(folder)
  const meta =
    folder === null
      ? null
      : [
          folder.email,
          phone,
          `cliente desde ${formatLocalDate(folder.created_at)}`,
        ]
          .filter(Boolean)
          .join(' · ')

  return (
    <section className="folder-page" aria-labelledby="folder-title">
      <nav className="breadcrumb" aria-label="Você está em">
        <button type="button" onClick={onBack}>
          Clientes
        </button>
        <span aria-hidden="true">/</span>
        <span>{name}</span>
      </nav>

      <header className="folder-head">
        <div className="folder-head__label">
          <div className="folder-head__title">
            <h1 id="folder-title">{name}</h1>
            {overdue && (
              <button
                className="overdue-link"
                type="button"
                onClick={() => selectTab('contracts')}
              >
                <span className="stamp stamp--bad">Em atraso</span>
                <span>ver parcelas</span>
              </button>
            )}
          </div>
          {meta !== null && <p className="folder-head__meta">{meta}</p>}
        </div>
        <div className="page-head__actions">
          <button
            className="secondary-button"
            type="button"
            disabled={folder === null || exporting}
            onClick={() => void handleExport()}
          >
            <Icon name="download" size={16} />
            {exporting ? 'Gerando ficha…' : 'Baixar ficha em PDF'}
          </button>
          <button
            className="primary-button"
            type="button"
            disabled={folder === null}
            onClick={openAttach}
          >
            <Icon name="plus" size={16} />
            Anexar documento
          </button>
        </div>
      </header>

      {exportError !== null && (
        <p className="feedback feedback--error" role="alert">
          {exportError}
        </p>
      )}

      <div
        className="folder-tabs"
        role="tablist"
        aria-label="Partes da pasta"
        onKeyDown={handleTabKey}
      >
        {TABS.map((item) => (
          <button
            key={item.id}
            ref={(element) => {
              tabRefs.current[item.id] = element
            }}
            className="folder-tab"
            type="button"
            role="tab"
            id={`folder-tab-${item.id}`}
            aria-selected={tab === item.id}
            aria-controls={`folder-panel-${item.id}`}
            tabIndex={tab === item.id ? 0 : -1}
            onClick={() => selectTab(item.id)}
          >
            {item.label}
            {item.id === 'documents' && documentCount !== null && (
              <small>{documentCount}</small>
            )}
          </button>
        ))}
      </div>

      <div className="folder-sheet">
        <div
          role="tabpanel"
          id={`folder-panel-${tab}`}
          aria-labelledby={`folder-tab-${tab}`}
          key={tab}
        >
          {state === 'loading' && (
            <div className="card activity-state" aria-busy="true">
              <span className="loader" aria-hidden="true" />
              <p>Abrindo a pasta…</p>
            </div>
          )}

          {state === 'error' && (
            <div className="card activity-state">
              <p role="alert">Não foi possível abrir esta pasta agora.</p>
              <button
                className="secondary-button"
                type="button"
                onClick={() => {
                  setState('loading')
                  setAttempt((current) => current + 1)
                }}
              >
                Tentar novamente
              </button>
            </div>
          )}

          {state === 'ready' && folder !== null && (
            <>
              {tab === 'summary' && (
                <FolderSummary
                  folder={folder}
                  loadSummaryDocuments={loadSummaryDocuments}
                  loadContracts={loadContracts}
                  onTabChange={selectTab}
                  onAttach={openAttach}
                  onCountsLoaded={handleCountsLoaded}
                />
              )}
              {tab === 'data' && (
                <div className="card">
                  {savedNotice !== null && (
                    <p className="feedback feedback--success" role="status">
                      {savedNotice}
                    </p>
                  )}
                  <ClientFolderForm
                    key={folder.updated_at}
                    mode="edit"
                    embedded
                    initialFolder={folder}
                    onSubmit={handleSave}
                    onCancel={() => selectTab('summary')}
                  />
                </div>
              )}
              {tab === 'documents' &&
                renderDocuments(folder, focusAttach, refreshCounts)}
              {tab === 'contracts' && renderContracts(folder, refreshCounts)}
            </>
          )}
        </div>
      </div>
    </section>
  )
}
