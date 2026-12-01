import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'

import { formatLocalDate } from '../lib/format'
import { FolderLabel } from '../ui/FolderLabel'
import { Icon } from '../ui/Icon'
import { ClientFolderForm } from './ClientFolderForm'
import type { ClientCursor, ClientFolder, ClientFolderPage } from './clientsApi'

interface ClientsPageProps {
  loadPage: (
    cursor: ClientCursor | null,
    query: string | null,
  ) => Promise<ClientFolderPage>
  createFolder: (input: {
    display_name: string
    email: string | null
    profile_data: Record<string, string>
  }) => Promise<ClientFolder>
  onOpenFolder: (folder: ClientFolder) => void
  startCreating?: boolean
  onCreateClosed?: () => void
  /** Busca feita pela barra do topo, já aplicada ao abrir a lista. */
  initialQuery?: string | null
}

export function ClientsPage({
  loadPage,
  createFolder,
  onOpenFolder,
  startCreating = false,
  onCreateClosed = () => undefined,
  initialQuery = null,
}: ClientsPageProps) {
  const [folders, setFolders] = useState<ClientFolder[]>([])
  const [nextCursor, setNextCursor] = useState<ClientCursor | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [moreState, setMoreState] = useState<'idle' | 'loading' | 'error'>(
    'idle',
  )
  const [searchInput, setSearchInput] = useState(initialQuery ?? '')
  const [activeQuery, setActiveQuery] = useState<string | null>(initialQuery)
  const [loadSequence, setLoadSequence] = useState(0)
  const [creating, setCreating] = useState(startCreating)
  const [createName, setCreateName] = useState('')
  const initialRequestRef = useRef<{
    key: string
    request: Promise<ClientFolderPage>
  } | null>(null)

  useEffect(() => {
    let active = true
    const requestKey = `${activeQuery ?? 'all'}:${loadSequence}`
    const cachedRequest = initialRequestRef.current
    const request =
      cachedRequest?.key === requestKey
        ? cachedRequest.request
        : loadPage(null, activeQuery)
    initialRequestRef.current = { key: requestKey, request }

    void request
      .then((page) => {
        if (!active) return
        setFolders(page.items)
        setNextCursor(page.nextCursor)
        setState('ready')
      })
      .catch(() => {
        if (active) setState('error')
      })

    return () => {
      active = false
    }
  }, [activeQuery, loadPage, loadSequence])

  const retryInitial = useCallback(() => {
    initialRequestRef.current = null
    setState('loading')
    setLoadSequence((current) => current + 1)
  }, [])

  const refresh = useCallback(() => {
    initialRequestRef.current = null
    setFolders([])
    setNextCursor(null)
    setMoreState('idle')
    setState('loading')
    setLoadSequence((current) => current + 1)
  }, [])

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = searchInput.trim() === '' ? null : searchInput.trim()
    if (query === activeQuery) return
    refresh()
    setActiveQuery(query)
  }

  function clearSearch() {
    setSearchInput('')
    if (activeQuery === null) return
    refresh()
    setActiveQuery(null)
  }

  const loadMore = useCallback(async () => {
    if (nextCursor === null || moreState === 'loading') return
    setMoreState('loading')
    try {
      const page = await loadPage(nextCursor, activeQuery)
      setFolders((current) => [...current, ...page.items])
      setNextCursor(page.nextCursor)
      setMoreState('idle')
    } catch {
      setMoreState('error')
    }
  }, [activeQuery, loadPage, moreState, nextCursor])

  function closeCreate() {
    setCreating(false)
    setCreateName('')
    onCreateClosed()
  }

  async function handleCreate(input: {
    display_name: string
    email: string | null
    profile_data: Record<string, string>
  }) {
    const created = await createFolder(input)
    onCreateClosed()
    // A pasta recém-criada abre direto: o próximo passo natural é anexar
    // documentos ou completar os dados dela.
    onOpenFolder(created)
  }

  if (creating) {
    return (
      <section className="clients-page" aria-labelledby="clients-title">
        <nav className="breadcrumb" aria-label="Você está em">
          <button type="button" onClick={closeCreate}>
            Clientes
          </button>
          <span aria-hidden="true">/</span>
          <span>Novo cliente</span>
        </nav>
        <header className="page-head">
          <div>
            <h1 id="clients-title">Novo cliente</h1>
            <p>
              Ao criar, a pasta do cliente abre para você anexar documentos.
            </p>
          </div>
        </header>
        <ClientFolderForm
          mode="create"
          initialName={createName}
          onSubmit={handleCreate}
          onCancel={closeCreate}
        />
      </section>
    )
  }

  return (
    <section className="clients-page" aria-labelledby="clients-title">
      <header className="page-head">
        <div>
          <h1 id="clients-title">Clientes</h1>
          <p>Cada cliente tem uma pasta com dados, documentos e parcelas.</p>
        </div>
        <div className="page-head__actions">
          <button
            className="primary-button"
            type="button"
            onClick={() => setCreating(true)}
          >
            <Icon name="plus" size={16} />
            Novo cliente
          </button>
        </div>
      </header>

      <form
        className="clients-page__search"
        role="search"
        onSubmit={handleSearchSubmit}
        noValidate
      >
        <div className="search-box">
          <label htmlFor="client-search" className="sr-only">
            Buscar cliente
          </label>
          <Icon name="search" size={17} />
          <input
            id="client-search"
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') clearSearch()
            }}
            placeholder="Buscar por nome"
            autoComplete="off"
          />
        </div>
        <button className="secondary-button" type="submit">
          Buscar
        </button>
      </form>

      <div className="clients-table" aria-live="polite">
        {state === 'loading' && (
          <div className="activity-state" aria-busy="true">
            <span className="loader" aria-hidden="true" />
            <p>Carregando clientes…</p>
          </div>
        )}

        {state === 'error' && (
          <div className="activity-state">
            <p role="alert">Não foi possível consultar os clientes agora.</p>
            <button
              className="secondary-button"
              type="button"
              onClick={retryInitial}
            >
              Tentar novamente
            </button>
          </div>
        )}

        {state === 'ready' && folders.length === 0 && (
          <div className="activity-state">
            <span className="activity-state__icon" aria-hidden="true">
              <Icon name="folder" size={18} />
            </span>
            {activeQuery === null ? (
              <>
                <p>
                  <strong>Nenhum cliente cadastrado ainda.</strong>
                </p>
                <p>Crie a primeira pasta; só o nome é obrigatório.</p>
                <button
                  className="primary-button compact-button"
                  type="button"
                  onClick={() => setCreating(true)}
                >
                  Novo cliente
                </button>
              </>
            ) : (
              <>
                <p>
                  <strong>
                    Nenhum cliente encontrado para “{activeQuery}”.
                  </strong>
                </p>
                <p>Confira a grafia ou busque só pelo primeiro nome.</p>
                <div className="activity-state__actions">
                  <button
                    className="primary-button compact-button"
                    type="button"
                    onClick={() => {
                      setCreateName(activeQuery)
                      setCreating(true)
                    }}
                  >
                    Cadastrar “{activeQuery}” como cliente
                  </button>
                  <button
                    className="secondary-button compact-button"
                    type="button"
                    onClick={clearSearch}
                  >
                    Limpar busca
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {state === 'ready' && folders.length > 0 && (
          <>
            <div className="clients-table__head" aria-hidden="true">
              <span>Nome</span>
              <span>E-mail</span>
              <span>Atualizada em</span>
              <span />
            </div>
            <ul className="clients-list">
              {folders.map((folder) => (
                <li key={folder.id}>
                  <button
                    className="clients-list__item"
                    type="button"
                    onClick={() => onOpenFolder(folder)}
                  >
                    <span className="clients-list__name">
                      <FolderLabel name={folder.display_name} />
                      <span>{folder.display_name}</span>
                    </span>
                    <span
                      className={`clients-list__email${folder.email === null ? ' clients-list__email--empty' : ''}`}
                    >
                      {folder.email ?? 'sem e-mail'}
                    </span>
                    <span className="clients-list__date">
                      {formatLocalDate(folder.updated_at)}
                    </span>
                    <Icon
                      name="chevron"
                      size={16}
                      className="clients-list__go"
                    />
                  </button>
                </li>
              ))}
            </ul>
            {(nextCursor !== null || moreState === 'error') && (
              <div className="clients-page__more">
                {moreState === 'error' && (
                  <p role="alert">Não foi possível carregar mais clientes.</p>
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
