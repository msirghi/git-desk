import { describe, expect, it } from 'vitest'

import { hashOf, parseHash, type Route } from './routes'

describe('parseHash', () => {
  it.each<[string, Route]>([
    ['', { page: 'home' }],
    ['#/', { page: 'home' }],
    ['#/nowhere', { page: 'home' }],
    ['#/repo/abc123', { page: 'repo', id: 'abc123' }],
    ['#/repo/abc123?tab=changes', { page: 'repo', id: 'abc123' }],
    ['#/settings', { page: 'settings' }],
    ['#/issues', { page: 'issues' }],
    ['#/pulls', { page: 'pulls', repo: undefined }],
    ['#/pulls?repo=acme%2Fapi', { page: 'pulls', repo: 'acme/api' }],
    ['#/deployments?repo=x', { page: 'deployments', repo: 'x' }],
    ['#/ticket/abc-12', { page: 'ticket', key: 'ABC-12' }],
    ['#/pull/github.com/acme/api/42', { page: 'pull', host: 'github.com', repo: 'acme/api', number: 42 }],
  ])('%s', (hash, route) => {
    expect(parseHash(hash)).toEqual(route)
  })

  it('does not take a ticket key that is not one', () => {
    expect(parseHash('#/ticket/nope')).toEqual({ page: 'home' })
  })
})

describe('hashOf', () => {
  it.each<Route>([
    { page: 'home' },
    { page: 'repo', id: 'abc123' },
    { page: 'settings' },
    { page: 'issues' },
    { page: 'pulls' },
    { page: 'pulls', repo: 'acme/api' },
    { page: 'deployments', repo: 'x' },
    { page: 'ticket', key: 'ABC-12' },
    { page: 'pull', host: 'github.com', repo: 'acme/api', number: 42 },
  ])('reads back the same route: %o', (route) => {
    expect(parseHash(`#${hashOf(route)}`)).toEqual({ repo: undefined, ...route })
  })
})
