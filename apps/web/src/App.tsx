import { useCallback, useEffect, useState, type FormEvent } from 'react'

import { listAuditEvents, listRecentAuditEvents } from './audit/auditApi'
import type { AuditCursor, AuditFilters } from './audit/auditApi'
import { AuditHistoryPage } from './audit/AuditHistoryPage'
import { RecentActivity } from './audit/RecentActivity'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { LoginPage } from './auth/LoginPage'
import { SetupPage } from './auth/SetupPage'
import { BackupPage } from './backups/BackupPage'
import type { BackupStatus } from './backups/backupApi'
import { ClientFolderPage, type FolderTab } from './clients/ClientFolderPage'
import {
  createClientFolder,
  exportClientProfile,
  getClientFolder,
  listClientFolders,
  listClientSituations,
  updateClientFolder,
} from './clients/clientsApi'
import type { ClientCursor, ClientFolder } from './clients/clientsApi'
import { ClientsPage } from './clients/ClientsPage'
import { CommunicationsPage } from './communications/CommunicationsPage'
import {
  createMessageTemplate,
  deleteMessageTemplate,
  getEmailSenderSettings,
  listEmailDispatches,
  listMessageTemplates,
  listRecipientCandidates,
  saveEmailSenderSettings,
  sendEmailBatch,
  updateMessageTemplate,
} from './communications/communicationsApi'
import type {
  EmailSenderSettings,
  MessageTemplate,
  MessageTemplatePayload,
  RecipientCandidateCursor,
  RecipientDocumentStatus,
} from './communications/communicationsApi'
import { ContractsPanel } from './contracts/ContractsPanel'
import {
  cancelClientContract,
  createClientContract,
  listClientContracts,
  recordInstallmentPayment,
} from './contracts/contractsApi'
import type {
  ClientContract,
  ContractInstallment,
  CreateContractInput,
} from './contracts/contractsApi'
import { ClientDocumentsPanel } from './documents/ClientDocumentsPanel'
import {
  attachClientDocument,
  exportClientDocument,
  listClientDocuments,
  openClientDocument,
  updateClientDocumentStatus,
} from './documents/documentsApi'
import type {
  ClientDocument,
  DocumentAnnotations,
  DocumentCursor,
  DocumentStatus,
} from './documents/documentsApi'
import { loadOverview } from './home/homeApi'
import { HomePage } from './home/HomePage'
import { LegacyImportPanel } from './imports/LegacyImportPanel'
import { importLegacyArchive, previewLegacyImport } from './imports/importsApi'
import { isTauriRuntime, pickImportFolder } from './lib/desktopShell'
import { formatLongToday } from './lib/format'
import { Brand } from './ui/Brand'
import { Icon, type IconName } from './ui/Icon'

type View =
  | 'home'
  | 'clients'
  | 'folder'
  | 'communications'
  | 'imports'
  | 'backups'
  | 'history'

type Section = Exclude<View, 'folder'>

const NAVIGATION: { view: Section; label: string; icon: IconName }[] = [
  { view: 'home', label: 'Início', icon: 'home' },
  { view: 'clients', label: 'Clientes', icon: 'clients' },
  { view: 'communications', label: 'E-mails', icon: 'mail' },
  { view: 'imports', label: 'Importar pastas antigas', icon: 'import' },
  { view: 'backups', label: 'Backup', icon: 'backup' },
  { view: 'history', label: 'Histórico', icon: 'history' },
]

interface OpenFolder {
  id: string
  name: string
}

function Root() {
  const {
    status,
    user,
    authenticatedGet,
    authenticatedRequest,
    authenticatedUpload,
    authenticatedDownload,
    authenticatedOpenDocument,
    logout,
    retry,
    invalidateSession,
  } = useAuth()
  const [logoutNotice, setLogoutNotice] = useState<string | null>(null)
  const [view, setView] = useState<View>('home')
  const [openFolder, setOpenFolder] = useState<OpenFolder | null>(null)
  const [folderTab, setFolderTab] = useState<FolderTab>('summary')
  const [creatingClient, setCreatingClient] = useState(false)
  const [clientsQuery, setClientsQuery] = useState<string | null>(null)
  const [topSearch, setTopSearch] = useState('')
  const [emailPreselect, setEmailPreselect] = useState<{
    clientId: string
    status: 'pending' | 'incorrect_incomplete'
  } | null>(null)
  const [backupBusy, setBackupBusy] = useState(false)
  const [backupReminder, setBackupReminder] = useState(false)

  useEffect(() => {
    if (status !== 'signed-in' || !isTauriRuntime()) return
    let active = true
    authenticatedGet<BackupStatus>('/backups/status')
      .then((value) => {
        if (active) setBackupReminder(value.reminder_due)
      })
      .catch(() => {
        /* A tela de backup oferece erro e nova tentativa. */
      })
    return () => {
      active = false
    }
  }, [status, authenticatedGet])

  const folderId = openFolder?.id ?? null

  const loadRecentActivity = useCallback(
    () => listRecentAuditEvents(authenticatedGet),
    [authenticatedGet],
  )

  const loadAuditPage = useCallback(
    (cursor: AuditCursor | null, filters: AuditFilters) =>
      listAuditEvents(authenticatedGet, { limit: 20, cursor, filters }),
    [authenticatedGet],
  )

  const loadHome = useCallback(
    () => loadOverview(authenticatedGet),
    [authenticatedGet],
  )

  const loadClientSituations = useCallback(
    (clientIds: string[]) => listClientSituations(authenticatedGet, clientIds),
    [authenticatedGet],
  )

  const loadClientsPage = useCallback(
    (cursor: ClientCursor | null, query: string | null) =>
      listClientFolders(authenticatedGet, { limit: 20, cursor, query }),
    [authenticatedGet],
  )

  const loadFolder = useCallback(
    (id: string) => getClientFolder(authenticatedGet, id),
    [authenticatedGet],
  )

  const createClient = useCallback(
    (input: {
      display_name: string
      email: string | null
      profile_data: Record<string, string>
    }) => createClientFolder(authenticatedRequest, input),
    [authenticatedRequest],
  )

  const updateClient = useCallback(
    (
      id: string,
      input: {
        display_name: string
        email: string | null
        profile_data: Record<string, string>
      },
    ) => updateClientFolder(authenticatedRequest, id, input),
    [authenticatedRequest],
  )

  const exportProfile = useCallback(
    (folder: ClientFolder) =>
      exportClientProfile(authenticatedDownload, folder.id),
    [authenticatedDownload],
  )

  const requireFolder = useCallback((): string => {
    if (folderId === null) throw new Error('no client folder is open')
    return folderId
  }, [folderId])

  const loadContracts = useCallback(async () => {
    return listClientContracts(authenticatedGet, requireFolder())
  }, [authenticatedGet, requireFolder])

  const createContract = useCallback(
    async (input: CreateContractInput) =>
      createClientContract(authenticatedRequest, requireFolder(), input),
    [authenticatedRequest, requireFolder],
  )

  const recordContractPayment = useCallback(
    async (
      contract: ClientContract,
      installment: ContractInstallment,
      paidOn: string,
    ) =>
      recordInstallmentPayment(authenticatedRequest, {
        clientId: requireFolder(),
        contractId: contract.id,
        installmentId: installment.id,
        paidOn,
      }),
    [authenticatedRequest, requireFolder],
  )

  const cancelContract = useCallback(
    async (contract: ClientContract) =>
      cancelClientContract(authenticatedRequest, requireFolder(), contract.id),
    [authenticatedRequest, requireFolder],
  )

  const loadDocumentsPage = useCallback(
    async (cursor: DocumentCursor | null) =>
      listClientDocuments(authenticatedGet, {
        clientId: requireFolder(),
        limit: 20,
        cursor,
      }),
    [authenticatedGet, requireFolder],
  )

  // O resumo da pasta lê de uma vez até 100 documentos (o máximo da API) para
  // contar situações e escolher os que pedem atenção.
  const loadSummaryDocuments = useCallback(
    async () =>
      listClientDocuments(authenticatedGet, {
        clientId: requireFolder(),
        limit: 100,
      }),
    [authenticatedGet, requireFolder],
  )

  const attachDocument = useCallback(
    async (input: { file: File; annotations: DocumentAnnotations }) =>
      attachClientDocument(authenticatedUpload, {
        clientId: requireFolder(),
        file: input.file,
        annotations: input.annotations,
      }),
    [authenticatedUpload, requireFolder],
  )

  const exportDocument = useCallback(
    async (item: { id: string }) =>
      exportClientDocument(authenticatedDownload, {
        clientId: requireFolder(),
        documentId: item.id,
      }),
    [authenticatedDownload, requireFolder],
  )

  const openDocument = useCallback(
    async (item: ClientDocument) =>
      openClientDocument(authenticatedOpenDocument, {
        clientId: requireFolder(),
        documentId: item.id,
        filename: item.original_filename,
      }),
    [authenticatedOpenDocument, requireFolder],
  )

  const updateDocumentStatus = useCallback(
    async (item: ClientDocument, documentStatus: DocumentStatus | null) =>
      updateClientDocumentStatus(authenticatedRequest, {
        clientId: requireFolder(),
        documentId: item.id,
        status: documentStatus,
      }),
    [authenticatedRequest, requireFolder],
  )

  const previewImport = useCallback(
    (sourcePath: string) =>
      previewLegacyImport(authenticatedRequest, sourcePath),
    [authenticatedRequest],
  )

  const runImport = useCallback(
    (sourcePath: string) =>
      importLegacyArchive(authenticatedRequest, sourcePath),
    [authenticatedRequest],
  )

  const loadTemplates = useCallback(
    () => listMessageTemplates(authenticatedGet),
    [authenticatedGet],
  )

  const createTemplate = useCallback(
    (payload: MessageTemplatePayload) =>
      createMessageTemplate(authenticatedRequest, payload),
    [authenticatedRequest],
  )

  const updateTemplate = useCallback(
    (template: MessageTemplate, payload: MessageTemplatePayload) =>
      updateMessageTemplate(authenticatedRequest, template.id, payload),
    [authenticatedRequest],
  )

  const deleteTemplate = useCallback(
    (template: MessageTemplate) =>
      deleteMessageTemplate(authenticatedRequest, template.id),
    [authenticatedRequest],
  )

  const loadCandidates = useCallback(
    (
      documentStatus: RecipientDocumentStatus,
      cursor: RecipientCandidateCursor | null,
    ) =>
      listRecipientCandidates(authenticatedGet, {
        status: documentStatus,
        limit: 20,
        cursor,
      }),
    [authenticatedGet],
  )

  const loadSenderSettings = useCallback(
    () => getEmailSenderSettings(authenticatedGet),
    [authenticatedGet],
  )

  const saveSenderSettings = useCallback(
    (settings: EmailSenderSettings) =>
      saveEmailSenderSettings(authenticatedRequest, settings),
    [authenticatedRequest],
  )

  const sendBatch = useCallback(
    (input: {
      template_id: string
      client_ids: string[]
      credential: string | null
      confirm_repeat: boolean
    }) => sendEmailBatch(authenticatedRequest, input),
    [authenticatedRequest],
  )

  const loadDispatches = useCallback(
    () => listEmailDispatches(authenticatedGet),
    [authenticatedGet],
  )

  const goTo = useCallback(
    (next: Section) => {
      if (backupBusy) return
      // Trocar de seção fecha a pasta aberta: documentos e parcelas pertencem
      // ao cliente que estava em tela, não à navegação seguinte.
      setOpenFolder(null)
      setCreatingClient(false)
      setClientsQuery(null)
      setEmailPreselect(null)
      setView(next)
    },
    [backupBusy],
  )

  // Do documento pendente direto para o e-mail, com o cliente já marcado.
  const requestByEmail = useCallback(
    (clientId: string, status: 'pending' | 'incorrect_incomplete') => {
      if (backupBusy) return
      setOpenFolder(null)
      setCreatingClient(false)
      setEmailPreselect({ clientId, status })
      setView('communications')
    },
    [backupBusy],
  )

  // A busca do topo leva à lista de clientes já filtrada pelo nome digitado.
  function searchClients(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (backupBusy) return
    const query = topSearch.trim()
    setOpenFolder(null)
    setCreatingClient(false)
    setClientsQuery(query === '' ? null : query)
    setTopSearch('')
    setView('clients')
  }

  const openClient = useCallback(
    (id: string, name: string, tab: FolderTab = 'summary') => {
      setOpenFolder({ id, name })
      setFolderTab(tab)
      setCreatingClient(false)
      setView('folder')
    },
    [],
  )

  const startNewClient = useCallback(() => {
    setOpenFolder(null)
    setClientsQuery(null)
    setCreatingClient(true)
    setView('clients')
  }, [])

  async function handleLogout() {
    setLogoutNotice(null)
    setView('home')
    setOpenFolder(null)
    try {
      await logout()
    } catch {
      setLogoutNotice(
        'Você saiu deste aplicativo, mas não foi possível confirmar o encerramento no serviço local.',
      )
    }
  }

  if (status === 'checking-setup') {
    return (
      <main className="status-screen" aria-busy="true">
        <Brand />
        <span className="loader" aria-hidden="true" />
        <p>Abrindo o Delta Force…</p>
      </main>
    )
  }
  if (status === 'setup-required') return <SetupPage />
  if (status === 'signed-out') return <LoginPage notice={logoutNotice} />
  if (status === 'unavailable') {
    return (
      <main className="status-screen">
        <Brand />
        <div className="status-icon" aria-hidden="true">
          !
        </div>
        <h1>Serviço local indisponível</h1>
        <p role="alert">
          O aplicativo não conseguiu falar com o serviço que guarda os dados
          neste computador. Feche e abra o Delta Force de novo; se continuar,
          reinicie o computador.
        </p>
        <button className="primary-button" type="button" onClick={retry}>
          Tentar novamente
        </button>
      </main>
    )
  }
  if (user === null) return null

  const activeSection: Section = view === 'folder' ? 'clients' : view

  return (
    <div className="workspace-shell">
      <aside className="workspace-sidebar">
        <Brand compact />
        <nav aria-label="Navegação principal">
          <ul className="workspace-nav">
            {NAVIGATION.map((item) => (
              <li key={item.view}>
                <button
                  className={`workspace-nav__item${activeSection === item.view ? ' workspace-nav__item--active' : ''}`}
                  type="button"
                  aria-current={
                    activeSection === item.view ? 'page' : undefined
                  }
                  disabled={backupBusy}
                  onClick={() => goTo(item.view)}
                >
                  <Icon name={item.icon} />
                  <span>{item.label}</span>
                  {item.view === 'backups' && backupReminder && (
                    <span
                      className="workspace-nav__flag"
                      title="Hora de fazer uma cópia"
                    />
                  )}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className="sidebar-foot">
          {backupReminder && view !== 'backups' && (
            <button
              className="sidebar-backup"
              type="button"
              disabled={backupBusy}
              onClick={() => goTo('backups')}
            >
              Hora de fazer uma cópia
            </button>
          )}
          <div className="sidebar-user">
            <span className="sidebar-user__name">
              <strong>{user.full_name}</strong>
              <small>{user.email}</small>
            </span>
            <button
              className="logout-button"
              type="button"
              onClick={() => void handleLogout()}
              disabled={backupBusy}
            >
              <Icon name="logout" size={16} />
              Sair
            </button>
          </div>
        </div>
      </aside>

      <main className="workspace-main">
        <div className="workspace-panel">
          <header className="workspace-topbar">
            <p className="workspace-topbar__today">{formatLongToday()}</p>
            {view !== 'clients' && (
              <form
                className="topbar-search"
                role="search"
                onSubmit={searchClients}
              >
                <div className="search-box">
                  <label htmlFor="topbar-search" className="sr-only">
                    Buscar cliente pelo nome
                  </label>
                  <Icon name="search" size={16} />
                  <input
                    id="topbar-search"
                    type="search"
                    value={topSearch}
                    disabled={backupBusy}
                    onChange={(event) => setTopSearch(event.target.value)}
                    placeholder="Buscar cliente pelo nome"
                    autoComplete="off"
                  />
                </div>
              </form>
            )}
          </header>
          <div className="workspace-content">
            {backupReminder && view === 'home' && (
              <div className="backup-reminder-banner" role="status">
                <span>
                  Está na hora de fazer uma nova cópia do Delta Force no HD
                  externo.
                </span>
                <button
                  className="secondary-button compact-button"
                  disabled={backupBusy}
                  onClick={() => goTo('backups')}
                >
                  Fazer cópia
                </button>
              </div>
            )}
            {view === 'backups' ? (
              <BackupPage
                get={authenticatedGet}
                request={authenticatedRequest}
                available={isTauriRuntime()}
                onBack={() => goTo('home')}
                onBusyChange={setBackupBusy}
                onBackupCreated={() => setBackupReminder(false)}
                onReminderChange={setBackupReminder}
                onRestored={() => {
                  setView('home')
                  setOpenFolder(null)
                  setLogoutNotice(
                    'Backup restaurado. Entre com a conta presente no backup.',
                  )
                  invalidateSession()
                }}
              />
            ) : view === 'history' ? (
              <AuditHistoryPage
                loadPage={loadAuditPage}
                onBack={() => goTo('home')}
              />
            ) : view === 'imports' ? (
              <LegacyImportPanel
                previewImport={previewImport}
                runImport={runImport}
                onBack={() => goTo('home')}
                pickFolder={isTauriRuntime() ? pickImportFolder : undefined}
              />
            ) : view === 'communications' ? (
              <CommunicationsPage
                key={
                  emailPreselect === null
                    ? 'emails'
                    : `emails:${emailPreselect.clientId}:${emailPreselect.status}`
                }
                preselect={emailPreselect ?? undefined}
                loadTemplates={loadTemplates}
                createTemplate={createTemplate}
                updateTemplate={updateTemplate}
                deleteTemplate={deleteTemplate}
                loadCandidates={loadCandidates}
                loadSenderSettings={loadSenderSettings}
                saveSenderSettings={saveSenderSettings}
                sendBatch={sendBatch}
                loadDispatches={loadDispatches}
                onBack={() => goTo('home')}
                onEditClient={(id, name) => openClient(id, name, 'data')}
              />
            ) : view === 'folder' && openFolder !== null ? (
              <ClientFolderPage
                key={openFolder.id}
                folderId={openFolder.id}
                initialName={openFolder.name}
                tab={folderTab}
                onTabChange={setFolderTab}
                onBack={() => goTo('clients')}
                loadFolder={loadFolder}
                updateFolder={updateClient}
                exportProfile={exportProfile}
                loadSummaryDocuments={loadSummaryDocuments}
                loadContracts={loadContracts}
                renderDocuments={(folder, focusAttach, onChanged) => (
                  <ClientDocumentsPanel
                    embedded
                    focusAttach={focusAttach}
                    onChanged={onChanged}
                    onRequestByEmail={(status) =>
                      requestByEmail(folder.id, status)
                    }
                    folder={folder}
                    loadPage={loadDocumentsPage}
                    attachDocument={attachDocument}
                    exportDocument={exportDocument}
                    openDocument={openDocument}
                    updateStatus={updateDocumentStatus}
                  />
                )}
                renderContracts={(folder, onChanged) => (
                  <ContractsPanel
                    embedded
                    onChanged={onChanged}
                    folder={folder}
                    loadContracts={loadContracts}
                    createContract={createContract}
                    recordPayment={recordContractPayment}
                    cancelContract={cancelContract}
                  />
                )}
              />
            ) : view === 'clients' ? (
              <ClientsPage
                key={creatingClient ? 'creating' : `list:${clientsQuery ?? ''}`}
                loadPage={loadClientsPage}
                loadSituations={loadClientSituations}
                initialQuery={clientsQuery}
                createFolder={createClient}
                startCreating={creatingClient}
                onCreateClosed={() => setCreatingClient(false)}
                onOpenFolder={(folder) =>
                  openClient(folder.id, folder.display_name)
                }
              />
            ) : (
              <HomePage
                loadOverview={loadHome}
                onOpenClient={openClient}
                onOpenClients={() => goTo('clients')}
                onNewClient={startNewClient}
                ownerName={user.full_name}
                activity={
                  <RecentActivity
                    loadEvents={loadRecentActivity}
                    onViewAll={() => goTo('history')}
                  />
                }
              />
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

export function App() {
  return (
    <AuthProvider>
      <Root />
    </AuthProvider>
  )
}
