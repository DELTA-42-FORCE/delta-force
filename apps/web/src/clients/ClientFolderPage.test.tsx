import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ClientContract } from '../contracts/contractsApi'
import type {
  ClientDocument,
  ClientDocumentPage,
} from '../documents/documentsApi'
import { ApiError, type DownloadedFile } from '../lib/apiClient'
import { saveDownloadedFile } from '../lib/download'
import { ClientFolderPage, type FolderTab } from './ClientFolderPage'
import type { ClientFolder } from './clientsApi'

// O download real usa URL.createObjectURL, ausente no jsdom.
vi.mock('../lib/download', () => ({ saveDownloadedFile: vi.fn() }))

const FOLDER: ClientFolder = {
  id: '00000000-0000-0000-0000-000000000001',
  display_name: 'Ana Souza',
  email: 'ana@exemplo.com.br',
  profile_data: { Telefone: '(92) 90000-0000', CPF: '000.000.000-00' },
  created_at: '2026-03-12T14:00:00Z',
  updated_at: '2026-11-18T14:30:00Z',
}

function document(
  id: string,
  title: string,
  status: ClientDocument['status'],
  storedAt = '2026-11-18T14:30:00Z',
): ClientDocument {
  return {
    id,
    client_folder_id: FOLDER.id,
    original_filename: `${id}.pdf`,
    media_type: 'application/pdf',
    byte_size: 421_888,
    checksum_sha256: 'a'.repeat(64),
    stored_at: storedAt,
    title,
    category: null,
    notes: null,
    status,
  }
}

const DOCUMENTS: ClientDocumentPage = {
  items: [
    document('rg', 'RG frente e verso', 'received_regular'),
    document('comprovante', 'Comprovante de residência', 'pending'),
    document('certidao', 'Certidão de antecedentes', 'incorrect_incomplete'),
  ],
  nextCursor: null,
}

const OVERDUE_CONTRACT: ClientContract = {
  id: 'contract-1',
  client_folder_id: FOLDER.id,
  total_amount_cents: 800_000,
  deposit_amount_cents: 200_000,
  balance_amount_cents: 600_000,
  installment_count: 3,
  signal_paid_on: '2026-09-15',
  status: 'active',
  is_overdue: true,
  cancelled_at: null,
  installments: [
    {
      id: 'i1',
      number: 1,
      amount_cents: 200_000,
      due_date: '2026-10-15',
      paid_on: '2026-10-15',
    },
    {
      id: 'i2',
      number: 2,
      amount_cents: 200_000,
      due_date: '2026-11-15',
      paid_on: null,
    },
    {
      id: 'i3',
      number: 3,
      amount_cents: 200_000,
      due_date: '2026-12-15',
      paid_on: null,
    },
  ],
  created_at: '2026-09-15T13:00:00Z',
  updated_at: '2026-10-15T13:00:00Z',
}

type Props = Parameters<typeof ClientFolderPage>[0]

function Harness(
  props: Partial<Omit<Props, 'tab' | 'onTabChange'>> & {
    initialTab?: FolderTab
    onTab?: (tab: FolderTab) => void
  },
) {
  const [tab, setTab] = useState<FolderTab>(props.initialTab ?? 'summary')
  return (
    <ClientFolderPage
      folderId={FOLDER.id}
      initialName={FOLDER.display_name}
      onBack={vi.fn()}
      loadFolder={() => Promise.resolve(FOLDER)}
      updateFolder={vi.fn()}
      exportProfile={vi.fn()}
      loadSummaryDocuments={() => Promise.resolve(DOCUMENTS)}
      loadContracts={() => Promise.resolve([OVERDUE_CONTRACT])}
      renderDocuments={(_, focusAttach) => (
        <p>Painel de documentos {focusAttach ? 'para anexar' : 'aberto'}</p>
      )}
      renderContracts={() => <p>Painel de parcelas</p>}
      {...props}
      tab={tab}
      onTabChange={(next) => {
        props.onTab?.(next)
        setTab(next)
      }}
    />
  )
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('ClientFolderPage', () => {
  it('summarises documents that need attention and the overdue contract', async () => {
    render(<Harness />)

    expect(
      await screen.findByRole('heading', {
        name: 'Documentos que pedem atenção',
      }),
    ).toBeVisible()
    const documents = screen.getByRole('heading', {
      name: 'Documentos que pedem atenção',
    }).parentElement!.parentElement!
    const names = within(documents)
      .getAllByRole('listitem')
      .map((item) => item.textContent)
    expect(names[0]).toContain('Certidão de antecedentes')
    expect(names[0]).toContain('Incorreto')
    expect(names[1]).toContain('Comprovante de residência')
    expect(names[1]).toContain('Pendente')
    expect(names).toHaveLength(2)
    expect(
      screen.getByText('1 recebido, 1 pendente, 1 incorreto', { exact: false }),
    ).toBeVisible()

    expect(
      screen.getByText('Parcela em atraso desde 15/11/2026', { exact: false }),
    ).toBeVisible()
    expect(screen.getByText('R$ 4.000,00')).toBeVisible()
    expect(screen.getAllByText('Em atraso')[0]).toBeVisible()
    expect(screen.getByRole('tab', { name: /Documentos/ })).toHaveTextContent(
      '3',
    )
  })

  it('shows the folder data and offers to edit it', async () => {
    const onTab = vi.fn()
    const user = userEvent.setup()
    render(<Harness onTab={onTab} />)

    expect(await screen.findByText('(92) 90000-0000')).toBeVisible()
    expect(
      screen.getByText(/ana@exemplo\.com\.br · \(92\) 90000-0000/),
    ).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Editar dados' }))

    expect(onTab).toHaveBeenCalledWith('data')
    expect(screen.getByLabelText('Nome do cliente')).toHaveValue('Ana Souza')
  })

  it('saves edited data and confirms', async () => {
    const updateFolder = vi.fn().mockResolvedValue({
      ...FOLDER,
      display_name: 'Ana Souza Lima',
      updated_at: '2026-11-30T10:00:00Z',
    })
    const user = userEvent.setup()
    render(<Harness initialTab="data" updateFolder={updateFolder} />)

    const name = await screen.findByLabelText('Nome do cliente')
    await user.clear(name)
    await user.type(name, 'Ana Souza Lima')
    await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))

    await waitFor(() =>
      expect(updateFolder).toHaveBeenCalledWith(FOLDER.id, {
        display_name: 'Ana Souza Lima',
        email: 'ana@exemplo.com.br',
        profile_data: FOLDER.profile_data,
      }),
    )
    expect(await screen.findByText('Dados salvos.')).toBeVisible()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Ana Souza Lima' }),
    ).toBeVisible()
  })

  it('opens the documents tab ready to attach', async () => {
    const user = userEvent.setup()
    render(<Harness />)

    await screen.findByRole('heading', { name: 'Documentos que pedem atenção' })
    await user.click(screen.getByRole('button', { name: 'Anexar documento' }))

    expect(screen.getByText('Painel de documentos para anexar')).toBeVisible()
    expect(screen.getByRole('tab', { name: /Documentos/ })).toHaveAttribute(
      'aria-selected',
      'true',
    )
  })

  it('moves between tabs with the arrow keys', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await screen.findByRole('heading', { name: 'Documentos que pedem atenção' })

    screen.getByRole('tab', { name: 'Resumo' }).focus()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Dados' })).toHaveFocus()
    await user.keyboard('{End}')
    expect(screen.getByRole('tab', { name: 'Parcelas' })).toHaveFocus()
    expect(screen.getByText('Painel de parcelas')).toBeVisible()
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('tab', { name: 'Resumo' })).toHaveFocus()
  })

  it('generates the profile PDF once even after a double click', async () => {
    const pending = deferred<DownloadedFile>()
    const exportProfile = vi.fn().mockReturnValue(pending.promise)
    const user = userEvent.setup()
    render(<Harness exportProfile={exportProfile} />)
    await screen.findByText('(92) 90000-0000')

    const button = screen.getByRole('button', { name: 'Baixar ficha em PDF' })
    await user.dblClick(button)

    expect(exportProfile).toHaveBeenCalledOnce()
    expect(exportProfile).toHaveBeenCalledWith(FOLDER)
    expect(
      screen.getByRole('button', { name: 'Gerando ficha…' }),
    ).toBeDisabled()

    pending.resolve({ blob: new Blob(['%PDF']), filename: 'ficha.pdf' })
    await waitFor(() => expect(saveDownloadedFile).toHaveBeenCalledOnce())
    expect(
      screen.getByRole('button', { name: 'Baixar ficha em PDF' }),
    ).toBeEnabled()
  })

  it('explains when the profile PDF cannot be generated', async () => {
    const exportProfile = vi
      .fn()
      .mockRejectedValue(new ApiError(500, 'internal server error'))
    const user = userEvent.setup()
    render(<Harness exportProfile={exportProfile} />)
    await screen.findByText('(92) 90000-0000')

    await user.click(
      screen.getByRole('button', { name: 'Baixar ficha em PDF' }),
    )

    expect(await screen.findByRole('alert')).toBeVisible()
    expect(saveDownloadedFile).not.toHaveBeenCalled()
  })

  it('offers to attach the first document of an empty folder', async () => {
    const user = userEvent.setup()
    render(
      <Harness
        loadSummaryDocuments={() =>
          Promise.resolve({ items: [], nextCursor: null })
        }
        loadContracts={() => Promise.resolve([])}
      />,
    )

    expect(
      await screen.findByText('Nenhum documento nesta pasta ainda.'),
    ).toBeVisible()
    expect(
      screen.getByText('Nenhum contrato cadastrado para este cliente.'),
    ).toBeVisible()
    expect(screen.queryByText('Em atraso')).not.toBeInTheDocument()
    await user.click(
      screen.getAllByRole('button', { name: 'Anexar documento' })[1],
    )
    expect(screen.getByText('Painel de documentos para anexar')).toBeVisible()
  })

  it('refreshes the header after a payment inside the tabs', async () => {
    const loadContracts = vi
      .fn<() => Promise<ClientContract[]>>()
      .mockResolvedValueOnce([OVERDUE_CONTRACT])
      .mockResolvedValue([{ ...OVERDUE_CONTRACT, is_overdue: false }])
    const user = userEvent.setup()
    render(
      <Harness
        loadContracts={loadContracts}
        renderContracts={(_, onChanged) => (
          <button type="button" onClick={onChanged}>
            Simular pagamento
          </button>
        )}
      />,
    )

    await screen.findByText('Parcela em atraso desde 15/11/2026', {
      exact: false,
    })
    const header = screen.getByRole('heading', { level: 1 }).parentElement!
    expect(within(header).getByText('Em atraso')).toBeVisible()

    await user.click(screen.getByRole('tab', { name: 'Parcelas' }))
    await user.click(screen.getByRole('button', { name: 'Simular pagamento' }))

    await waitFor(() =>
      expect(within(header).queryByText('Em atraso')).not.toBeInTheDocument(),
    )
  })

  it('retries when the folder cannot be opened', async () => {
    const loadFolder = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(FOLDER)
    const user = userEvent.setup()
    render(<Harness loadFolder={loadFolder} />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Não foi possível abrir esta pasta agora.',
    )
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))

    expect(await screen.findByText('(92) 90000-0000')).toBeVisible()
    expect(loadFolder).toHaveBeenCalledTimes(2)
  })
})
