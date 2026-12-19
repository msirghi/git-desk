import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { asBool, asNumber, asStrings, oneOf } from './parse'
import {
  clearStoredCache,
  moveLegacyKeys,
  readStored,
  removeStored,
  storedValue,
  subscribeStored,
  useStored,
  writeStored,
} from './storage'

afterEach(() => {
  cleanup()
  localStorage.clear()
  sessionStorage.clear()
  clearStoredCache()
})

describe('readStored / writeStored', () => {
  it('gives the fallback when nothing is stored', () => {
    expect(readStored('k', 42)).toBe(42)
  })

  it('reads back what was written, as JSON', () => {
    writeStored('k', { a: [1, 2] })
    expect(localStorage.getItem('k')).toBe('{"a":[1,2]}')
    clearStoredCache()
    expect(readStored('k', null)).toEqual({ a: [1, 2] })
  })

  it('reads plain strings written before values were JSON', () => {
    localStorage.setItem('k', 'squash')
    expect(readStored('k', 'merge', { parse: oneOf(['merge', 'squash', 'rebase']) })).toBe('squash')
  })

  it('gives the fallback when the parser turns the value down', () => {
    localStorage.setItem('k', '"octopus"')
    expect(readStored('k', 'merge', { parse: oneOf(['merge', 'squash']) })).toBe('merge')
  })

  it('removes the key on null', () => {
    writeStored('k', 1)
    removeStored('k')
    expect(localStorage.getItem('k')).toBeNull()
    expect(readStored('k', 0)).toBe(0)
  })

  it('keeps session values apart from local ones', () => {
    writeStored('k', 'tab', 'session')
    expect(sessionStorage.getItem('k')).toBe('"tab"')
    expect(readStored('k', 'none')).toBe('none')
    expect(readStored('k', 'none', { area: 'session' })).toBe('tab')
  })

  it('still holds the value when the browser will not keep it', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    writeStored('k', 5)
    expect(readStored('k', 0)).toBe(5)
    expect(warn).toHaveBeenCalled()
    set.mockRestore()
    warn.mockRestore()
  })
})

describe('subscribeStored', () => {
  it('tells on a write to its key only', () => {
    const cb = vi.fn()
    const stop = subscribeStored('k', cb)
    writeStored('other', 1)
    writeStored('k', 1)
    expect(cb).toHaveBeenCalledTimes(1)
    stop()
    writeStored('k', 2)
    expect(cb).toHaveBeenCalledTimes(1)
  })

  it('reads again when another tab writes', () => {
    writeStored('k', 1)
    const cb = vi.fn()
    subscribeStored('k', cb)
    localStorage.setItem('k', '2')
    window.dispatchEvent(new StorageEvent('storage', { key: 'k', storageArea: localStorage }))
    expect(cb).toHaveBeenCalled()
    expect(readStored('k', 0)).toBe(2)
  })
})

describe('useStored', () => {
  it('is state that every reader of the key shares', () => {
    const a = renderHook(() => useStored('k', false, { parse: asBool }))
    const b = renderHook(() => useStored('k', false, { parse: asBool }))
    act(() => a.result.current[1](true))
    expect(a.result.current[0]).toBe(true)
    expect(b.result.current[0]).toBe(true)
  })
})

describe('fallbacks', () => {
  it('are each reader’s own', () => {
    expect(readStored('k', 'a')).toBe('a')
    expect(readStored('k', 'b')).toBe('b')
  })
})

describe('storedValue', () => {
  it('reads, writes and removes one key', () => {
    const list = storedValue<string[]>('k', [], { parse: asStrings })
    expect(list.get()).toEqual([])
    list.set(['a'])
    expect(list.get()).toEqual(['a'])
    list.remove()
    expect(list.get()).toEqual([])
  })
})

describe('parsers', () => {
  it.each([
    [true, true],
    [1, true],
    ['1', true],
    ['true', true],
    [false, false],
    ['0', false],
    ['yes', undefined],
  ])('asBool(%o) is %o', (v, out) => {
    expect(asBool(v)).toBe(out)
  })

  it('asNumber takes numbers and numeric strings', () => {
    expect(asNumber(3)).toBe(3)
    expect(asNumber('320')).toBe(320)
    expect(asNumber('')).toBeUndefined()
    expect(asNumber('wide')).toBeUndefined()
  })

  it('asStrings drops what is not a string', () => {
    expect(asStrings(['a', 1, null, 'b'])).toEqual(['a', 'b'])
    expect(asStrings({})).toBeUndefined()
  })
})

describe('moveLegacyKeys', () => {
  it('renames keys from before 1.2 to reef:, keeping a newer value that is already there', () => {
    localStorage.setItem('git-desk:theme', '"dark"')
    localStorage.setItem('git-desk:tabs', '["a"]')
    localStorage.setItem('reef:tabs', '["b"]')
    localStorage.setItem('other', '1')

    moveLegacyKeys(localStorage)

    expect(localStorage.getItem('reef:theme')).toBe('"dark"')
    expect(localStorage.getItem('reef:tabs')).toBe('["b"]')
    expect(localStorage.getItem('git-desk:theme')).toBeNull()
    expect(localStorage.getItem('git-desk:tabs')).toBeNull()
    expect(localStorage.getItem('other')).toBe('1')
  })
})
