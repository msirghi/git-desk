import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { api, type ReleaseInfo } from '../../../../lib/api'
import { SettingsMenu } from './SettingsMenu'

vi.mock('../../../../lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../../lib/api')>()
  return { ...real, api: { ...real.api, release: vi.fn(), update: vi.fn() } }
})

const release = vi.mocked(api.release)
const update = vi.mocked(api.update)

const info = (o: Partial<ReleaseInfo>): ReleaseInfo => ({
  current: '0.48.2',
  latest: '0.48.2',
  updateAvailable: false,
  channel: 'archive',
  canUpdate: true,
  ...o,
})

function openMenu() {
  render(
    <>
      <a href="#/settings">Settings</a>
      <a href="#/pulls">Pull requests</a>
      <SettingsMenu />
    </>,
  )
  fireEvent.contextMenu(screen.getByText('Settings'))
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('SettingsMenu', () => {
  it('opens on a right-click on Settings only, and asks GitHub afresh', async () => {
    release.mockResolvedValue(info({}))
    render(
      <>
        <a href="#/pulls">Pull requests</a>
        <SettingsMenu />
      </>,
    )
    fireEvent.contextMenu(screen.getByText('Pull requests'))
    expect(screen.queryByRole('menu')).toBeNull()
    cleanup()

    openMenu()
    expect(screen.getByRole('menu', { name: 'Settings and updates' })).toBeTruthy()
    expect(await screen.findByText('Up to date')).toBeTruthy()
    expect(release).toHaveBeenCalledWith(true)
    expect(screen.queryByText(/Update to/)).toBeNull()
  })

  it('offers the update when a newer version is out, and installs it', async () => {
    release.mockResolvedValue(info({ latest: '0.48.3', updateAvailable: true }))
    update.mockReturnValue(new Promise(() => {})) // the server restarts: no answer while we look
    openMenu()
    const button = await screen.findByRole('menuitem', { name: 'Update to 0.48.3' })
    expect(screen.getByText('0.48.3 is available')).toBeTruthy()
    await act(async () => fireEvent.click(button))
    expect(update).toHaveBeenCalled()
    expect(screen.getByRole('menuitem', { name: 'Updating…' })).toBeTruthy()
  })

  it('says to run reef update when this copy cannot update itself', async () => {
    release.mockResolvedValue(info({ latest: '0.48.3', updateAvailable: true, canUpdate: false }))
    openMenu()
    expect(await screen.findByText(/reef update/)).toBeTruthy()
    expect(screen.queryByRole('menuitem', { name: /Update to/ })).toBeNull()
  })

  it('says when GitHub cannot be reached', async () => {
    release.mockRejectedValue(new Error('offline'))
    openMenu()
    expect(await screen.findByText("Can't check for updates")).toBeTruthy()
  })

  it('closes on Escape and opens Settings from its item', async () => {
    release.mockResolvedValue(info({}))
    openMenu()
    await screen.findByText('Up to date')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()

    fireEvent.contextMenu(screen.getByText('Settings'))
    await screen.findByText('Up to date')
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open Settings' }))
    expect(location.hash).toBe('#/settings')
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
