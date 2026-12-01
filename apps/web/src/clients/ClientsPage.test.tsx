import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ClientCursor, ClientFolder, ClientFolderPage } from './clientsApi'
import { ClientsPage } from './ClientsPage'

const ANA_ID = '00000000-0000-0000-0000-000000000001'
const BRUNO_ID = '00000000-0000-0000-0000-000000000002'

const CURSOR: ClientCursor = {
  display_name: 'Ana Souza',
  id: ANA_ID,
}

type LoadPage = (
  cursor: ClientCursor | null,
  query: string | null,
) => Promise<ClientFolderPage>

function folder(id: string, displayName: string): ClientFolder {
  return {
    id,
    display_name: displayName,
    email: null,
    profile_data: {},
    created_at: '2026-08-22T18:30:00Z',
    updated_at: '2026-08-22T18:30:00Z',
  }
}

function page(
  id: string,
  displayName: string,
  nextCursor: ClientCursor | null,
): ClientFolderPage {
  return { items: [folder(id, displayName)], nextCursor }
}

const EMPTY: ClientFolderPage = { items: [], nextCursor: null }

function renderPage(
  props: Partial<Parameters<typeof ClientsPage>[0]> & { loadPage: LoadPage },
) {
  const onOpenFolder = props.onOpenFolder ?? vi.fn()
  const createFolder = props.createFolder ?? vi.fn()
  render(
    <ClientsPage
      createFolder={createFolder}
      onOpenFolder={onOpenFolder}
      {...props}
    />,
  )
  return { onOpenFolder, createFolder }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ClientsPage', () => {
  it('shows who is overdue or has documents to solve, and who is fine', async () => {
    const loadPage = vi.fn<LoadPage>().mockResolvedValue({
      items: [folder(ANA_ID, 'Ana Souza'), folder(BRUNO_ID, 'Bruno Lima')],
      nextCursor: null,
    })
    const loadSituations = vi.fn().mockResolvedValue([
      {
        client_id: ANA_ID,
        overdue_installments: 2,
        oldest_overdue_due_date: '2026-10-15',
        pending_documents: 0,
        incorrect_documents: 0,
        overdue_amount_cents: 200_000,
      },
    ])
    renderPage({ loadPage, loadSituations })

    expect(await screen.findByText('desde 15/10')).toBeVisible()
    expect(screen.getByText('Em atraso')).toBeVisible()
    // Quem não voltou na consulta está em dia.
    expect(screen.getByText('Em dia')).toBeVisible()
    expect(loadSituations).toHaveBeenCalledWith([ANA_ID, BRUNO_ID])
  })

  it('offers to register the name that the search did not find', async () => {
    const loadPage = vi.fn<LoadPage>().mockResolvedValue(EMPTY)
    const user = userEvent.setup()
    renderPage({ loadPage, initialQuery: 'Zacarias Sintético' })

    await user.click(
      await screen.findByRole('button', {
        name: 'Cadastrar “Zacarias Sintético” como cliente',
      }),
    )

    expect(screen.getByLabelText('Nome do cliente')).toHaveValue(
      'Zacarias Sintético',
    )
  })

  it('loads older pages with the stable cursor and keeps prior clients', async () => {
    const loadPage = vi
      .fn<LoadPage>()
      .mockResolvedValueOnce(page(ANA_ID, 'Ana Souza', CURSOR))
      .mockResolvedValueOnce(page(BRUNO_ID, 'Bruno Lima', null))
    const user = userEvent.setup()
    renderPage({ loadPage })

    expect(await screen.findByText('Ana Souza')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Carregar mais' }))

    expect(await screen.findByText('Bruno Lima')).toBeVisible()
    expect(screen.getByText('Ana Souza')).toBeVisible()
    expect(loadPage).toHaveBeenNthCalledWith(1, null, null)
    expect(loadPage).toHaveBeenNthCalledWith(2, CURSOR, null)
  })

  it('shows an explicit empty state with a way to create the first folder', async () => {
    const user = userEvent.setup()
    renderPage({ loadPage: () => Promise.resolve(EMPTY) })

    expect(
      await screen.findByText('Nenhum cliente cadastrado ainda.'),
    ).toBeVisible()
    const buttons = screen.getAllByRole('button', { name: 'Novo cliente' })
    await user.click(buttons[buttons.length - 1])

    expect(screen.getByRole('heading', { name: 'Novo cliente' })).toBeVisible()
  })

  it('retries an initial failure', async () => {
    const loadPage = vi
      .fn<LoadPage>()
      .mockRejectedValueOnce(new Error('service unavailable'))
      .mockResolvedValueOnce(EMPTY)
    const user = userEvent.setup()
    renderPage({ loadPage })

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível consultar os clientes agora.',
    )
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    await waitFor(() => expect(loadPage).toHaveBeenCalledTimes(2))
    expect(
      await screen.findByText('Nenhum cliente cadastrado ainda.'),
    ).toBeVisible()
  })

  it('reloads from the first page when the search changes and can clear it', async () => {
    const loadPage = vi.fn<LoadPage>().mockResolvedValue(EMPTY)
    const user = userEvent.setup()
    renderPage({ loadPage })
    await waitFor(() => expect(loadPage).toHaveBeenCalledTimes(1))

    await user.type(screen.getByLabelText('Buscar cliente'), 'ana')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    await waitFor(() => expect(loadPage).toHaveBeenCalledTimes(2))
    expect(loadPage).toHaveBeenNthCalledWith(2, null, 'ana')
    expect(
      await screen.findByText('Nenhum cliente encontrado para “ana”.'),
    ).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Limpar busca' }))
    await waitFor(() => expect(loadPage).toHaveBeenCalledTimes(3))
    expect(loadPage).toHaveBeenNthCalledWith(3, null, null)
    expect(screen.getByLabelText('Buscar cliente')).toHaveValue('')
  })

  it('does not reload when the same search is submitted twice', async () => {
    const loadPage = vi.fn<LoadPage>().mockResolvedValue(EMPTY)
    const user = userEvent.setup()
    renderPage({ loadPage })
    await waitFor(() => expect(loadPage).toHaveBeenCalledTimes(1))

    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    expect(loadPage).toHaveBeenCalledTimes(1)
  })

  it('opens the folder of the chosen client', async () => {
    const onOpenFolder = vi.fn()
    const user = userEvent.setup()
    renderPage({
      loadPage: () => Promise.resolve(page(ANA_ID, 'Ana Souza', null)),
      onOpenFolder,
    })

    await user.click(await screen.findByRole('button', { name: /Ana Souza/ }))

    expect(onOpenFolder).toHaveBeenCalledWith(folder(ANA_ID, 'Ana Souza'))
  })

  it('creates a client and opens the new folder', async () => {
    const loadPage = vi.fn<LoadPage>().mockResolvedValue(EMPTY)
    const created = folder(ANA_ID, 'Ana Souza')
    const createFolder = vi.fn().mockResolvedValue(created)
    const onOpenFolder = vi.fn()
    const user = userEvent.setup()
    renderPage({ loadPage, createFolder, onOpenFolder })
    await waitFor(() => expect(loadPage).toHaveBeenCalledTimes(1))

    await user.click(screen.getAllByRole('button', { name: 'Novo cliente' })[0])
    await user.type(screen.getByLabelText('Nome do cliente'), 'Ana Souza')
    await user.click(screen.getByRole('button', { name: 'Criar cliente' }))

    await waitFor(() =>
      expect(createFolder).toHaveBeenCalledWith({
        display_name: 'Ana Souza',
        email: null,
        profile_data: {},
      }),
    )
    expect(onOpenFolder).toHaveBeenCalledWith(created)
  })

  it('asks for a name before calling the service', async () => {
    const createFolder = vi.fn()
    const user = userEvent.setup()
    renderPage({ loadPage: () => Promise.resolve(EMPTY), createFolder })

    await user.click(
      (await screen.findAllByRole('button', { name: 'Novo cliente' }))[0],
    )
    await user.click(screen.getByRole('button', { name: 'Criar cliente' }))

    expect(createFolder).not.toHaveBeenCalled()
    const name = screen.getByLabelText('Nome do cliente')
    expect(name).toHaveAttribute('aria-invalid', 'true')
    expect(name).toHaveFocus()
    expect(screen.getByText('Digite o nome do cliente.')).toBeVisible()
  })

  it('keeps the form open and identifies an invalid optional email', async () => {
    const createFolder = vi.fn()
    const user = userEvent.setup()
    renderPage({ loadPage: () => Promise.resolve(EMPTY), createFolder })

    await user.click(
      (await screen.findAllByRole('button', { name: 'Novo cliente' }))[0],
    )
    await user.type(screen.getByLabelText('Nome do cliente'), 'Ana Souza')
    const email = screen.getByLabelText('E-mail para comunicações (opcional)')
    await user.type(email, 'email-invalido')
    await user.click(screen.getByRole('button', { name: 'Criar cliente' }))

    expect(createFolder).not.toHaveBeenCalled()
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(
      screen.getByText(
        'Digite um e-mail completo, como nome@provedor.com.br, ou deixe em branco.',
      ),
    ).toBeVisible()
    expect(email).toHaveFocus()
  })

  it('adds a suggested field and focuses its value', async () => {
    const createFolder = vi.fn().mockResolvedValue(folder(ANA_ID, 'Ana'))
    const user = userEvent.setup()
    renderPage({ loadPage: () => Promise.resolve(EMPTY), createFolder })

    await user.click(
      (await screen.findAllByRole('button', { name: 'Novo cliente' }))[0],
    )
    await user.type(screen.getByLabelText('Nome do cliente'), 'Ana')
    await user.click(screen.getByRole('button', { name: '+ Telefone' }))
    await waitFor(() =>
      expect(screen.getByLabelText('Valor do campo')).toHaveFocus(),
    )
    await user.keyboard('(92) 90000-0000')
    expect(
      screen.queryByRole('button', { name: '+ Telefone' }),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Criar cliente' }))

    await waitFor(() =>
      expect(createFolder).toHaveBeenCalledWith({
        display_name: 'Ana',
        email: null,
        profile_data: { Telefone: '(92) 90000-0000' },
      }),
    )
  })

  it('does not keep a suggested field left empty', async () => {
    const createFolder = vi.fn().mockResolvedValue(folder(ANA_ID, 'Ana'))
    const user = userEvent.setup()
    renderPage({ loadPage: () => Promise.resolve(EMPTY), createFolder })

    await user.click(
      (await screen.findAllByRole('button', { name: 'Novo cliente' }))[0],
    )
    await user.type(screen.getByLabelText('Nome do cliente'), 'Ana')
    await user.click(screen.getByRole('button', { name: '+ CPF' }))
    await user.click(screen.getByRole('button', { name: 'Criar cliente' }))

    await waitFor(() =>
      expect(createFolder).toHaveBeenCalledWith({
        display_name: 'Ana',
        email: null,
        profile_data: {},
      }),
    )
  })

  it('starts on the form when asked and reports when it is closed', async () => {
    const onCreateClosed = vi.fn()
    const user = userEvent.setup()
    renderPage({
      loadPage: () => Promise.resolve(EMPTY),
      startCreating: true,
      onCreateClosed,
    })

    expect(screen.getByRole('heading', { name: 'Novo cliente' })).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(onCreateClosed).toHaveBeenCalledOnce()
    expect(
      await screen.findByRole('heading', { name: 'Clientes' }),
    ).toBeVisible()
  })
})
