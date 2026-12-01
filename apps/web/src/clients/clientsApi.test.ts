import { describe, expect, it, vi } from 'vitest'

import {
  createClientFolder,
  exportClientProfile,
  getClientFolder,
  listClientFolders,
  updateClientFolder,
  listClientSituations,
} from './clientsApi'

describe('listClientFolders', () => {
  it('requests a bounded page without extra params by default', async () => {
    const authenticatedGet = vi.fn().mockResolvedValue({
      items: [],
      next_cursor: null,
    })

    await listClientFolders(authenticatedGet, { limit: 20 })

    expect(authenticatedGet).toHaveBeenCalledWith('/clients?limit=20')
  })

  it('encodes the query and cursor when loading an older, filtered page', async () => {
    const authenticatedGet = vi.fn().mockResolvedValue({
      items: [],
      next_cursor: null,
    })

    await listClientFolders(authenticatedGet, {
      limit: 20,
      query: 'ana',
      cursor: {
        display_name: 'Ana Souza',
        id: '00000000-0000-0000-0000-000000000001',
      },
    })

    expect(authenticatedGet).toHaveBeenCalledWith(
      '/clients?limit=20&query=ana&before_display_name=Ana+Souza&before_id=00000000-0000-0000-0000-000000000001',
    )
  })
})

describe('getClientFolder', () => {
  it('requests a single client by id', async () => {
    const client = {
      id: '00000000-0000-0000-0000-000000000001',
      display_name: 'Ana Souza',
      profile_data: {},
      created_at: '2026-08-22T18:30:00Z',
      updated_at: '2026-08-22T18:30:00Z',
    }
    const authenticatedGet = vi.fn().mockResolvedValue(client)

    await expect(
      getClientFolder(authenticatedGet, '00000000-0000-0000-0000-000000000001'),
    ).resolves.toEqual(client)
    expect(authenticatedGet).toHaveBeenCalledWith(
      '/clients/00000000-0000-0000-0000-000000000001',
    )
  })
})

describe('createClientFolder', () => {
  it('posts the display name and optional profile data', async () => {
    const authenticatedRequest = vi.fn().mockResolvedValue({})

    await createClientFolder(authenticatedRequest, {
      display_name: 'Ana Souza',
      profile_data: { telefone: '123' },
    })

    expect(authenticatedRequest).toHaveBeenCalledWith('/clients', {
      method: 'POST',
      body: { display_name: 'Ana Souza', profile_data: { telefone: '123' } },
    })
  })
})

describe('updateClientFolder', () => {
  it('sends a PUT with the updated fields', async () => {
    const authenticatedRequest = vi.fn().mockResolvedValue({})

    await updateClientFolder(
      authenticatedRequest,
      '00000000-0000-0000-0000-000000000001',
      {
        display_name: 'Ana Souza Lima',
        profile_data: {},
      },
    )

    expect(authenticatedRequest).toHaveBeenCalledWith(
      '/clients/00000000-0000-0000-0000-000000000001',
      {
        method: 'PUT',
        body: { display_name: 'Ana Souza Lima', profile_data: {} },
      },
    )
  })
})

describe('exportClientProfile', () => {
  it('downloads the profile PDF for the given client', async () => {
    const file = { blob: new Blob(['%PDF']), filename: 'ficha-cadastral.pdf' }
    const authenticatedDownload = vi.fn().mockResolvedValue(file)

    await expect(
      exportClientProfile(
        authenticatedDownload,
        '00000000-0000-0000-0000-000000000001',
      ),
    ).resolves.toBe(file)
    expect(authenticatedDownload).toHaveBeenCalledWith(
      '/clients/00000000-0000-0000-0000-000000000001/profile.pdf',
    )
  })
})

describe('listClientSituations', () => {
  it('asks only for the clients on screen, one parameter per client', async () => {
    const get = vi.fn().mockResolvedValue({ items: [] })

    await listClientSituations(get, ['a1', 'b2'])

    expect(get).toHaveBeenCalledWith(
      '/overview/client-situations?client_id=a1&client_id=b2',
    )
  })

  it('does not call the service for an empty page', async () => {
    const get = vi.fn()

    await expect(listClientSituations(get, [])).resolves.toEqual([])
    expect(get).not.toHaveBeenCalled()
  })
})
