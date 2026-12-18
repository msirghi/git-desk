// A GET changes nothing. Any page the browser has open on localhost counts as the same site
// for the sign-in cookie, so it can make a GET that carries it (an <img>, a link). It cannot
// read the answer (no CORS) nor make a POST we accept (X-Git-Desk, see server.ts): as long as a
// GET only reads, such a page can do nothing. The router runs every GET inside readOnly(), and
// mutateRepository (every change to a repository) refuses to run there.
import { AsyncLocalStorage } from 'node:async_hooks'

const store = new AsyncLocalStorage<true>()

/** Runs `fn` as a read: nothing it starts, however deep, may change a repository. */
export const readOnly = <T>(fn: () => T): T => store.run(true, fn)

/**
 * Runs `fn` outside any request: for background work (timers) that must keep its right to
 * change repositories even when a GET happened to start it.
 */
export const inBackground = <T>(fn: () => T): T => store.exit(fn)

/** Throws inside readOnly(): `what` is a change, and a GET must not make one. */
export function assertWritable(what: string) {
  if (store.getStore()) throw new ReadOnlyError(`${what} was asked for in a GET request: changes need a POST`)
}

export class ReadOnlyError extends Error {}
