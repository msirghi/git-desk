// A small WebSocket server (RFC 6455), enough for the terminals: text messages both ways,
// ping / pong and close. Node has no WebSocket server of its own, and the release stays
// one file with Node built-ins only. Who may connect is decided before accept() (http/server.ts).
import { createHash } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { Socket } from 'node:net'
import type { Duplex } from 'node:stream'

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
/** The largest message we take from the browser: keystrokes and pastes. */
const MAX_MESSAGE = 1024 * 1024

export interface WsConn {
  send(text: string): void
  close(code?: number): void
  /** Bytes queued for the browser and not yet sent. */
  pending(): number
  onMessage: (text: string) => void
  onClose: () => void
  onDrain: () => void
}

/** Answers the handshake and returns the connection, or null (and closes) when the request is not one. */
export function acceptWebSocket(req: IncomingMessage, socket: Duplex, head: Buffer): WsConn | null {
  const key = req.headers['sec-websocket-key']
  if (
    req.headers.upgrade?.toLowerCase() !== 'websocket' ||
    req.headers['sec-websocket-version'] !== '13' ||
    typeof key !== 'string' ||
    !/^[A-Za-z0-9+/]{22}==$/.test(key)
  ) {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
    return null
  }
  const accept = createHash('sha1')
    .update(key + GUID)
    .digest('base64')
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  )

  let closed = false
  let buf: Buffer = head.length ? Buffer.from(head) : Buffer.alloc(0)
  let parts: Buffer[] = []
  let partsLength = 0

  const frame = (op: number, payload: Buffer) => {
    if (closed || socket.destroyed) return
    const n = payload.length
    const header = n < 126 ? Buffer.alloc(2) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10)
    header[0] = 0x80 | op
    if (n < 126) header[1] = n
    else if (n < 65536) {
      header[1] = 126
      header.writeUInt16BE(n, 2)
    } else {
      header[1] = 127
      header.writeBigUInt64BE(BigInt(n), 2)
    }
    socket.write(Buffer.concat([header, payload]))
  }

  const conn: WsConn = {
    send: (text) => frame(0x1, Buffer.from(text, 'utf8')),
    close: (code = 1000) => {
      if (closed) return
      const p = Buffer.alloc(2)
      p.writeUInt16BE(code)
      frame(0x8, p)
      closed = true
      socket.end()
      conn.onClose()
    },
    pending: () => socket.writableLength,
    onMessage: () => {},
    onClose: () => {},
    onDrain: () => {},
  }

  const drop = () => {
    if (closed) return
    closed = true
    socket.destroy()
    conn.onClose()
  }

  const read = () => {
    while (buf.length >= 2) {
      const fin = (buf[0] & 0x80) !== 0
      const op = buf[0] & 0x0f
      const masked = (buf[1] & 0x80) !== 0
      let len = buf[1] & 0x7f
      let at = 2
      if (len === 126) {
        if (buf.length < 4) return
        len = buf.readUInt16BE(2)
        at = 4
      } else if (len === 127) {
        if (buf.length < 10) return
        const big = buf.readBigUInt64BE(2)
        if (big > BigInt(MAX_MESSAGE)) return conn.close(1009)
        len = Number(big)
        at = 10
      }
      // A browser always masks what it sends; anything else is not a browser.
      if (!masked) return conn.close(1002)
      if (len > MAX_MESSAGE) return conn.close(1009)
      if (buf.length < at + 4 + len) return
      const mask = buf.subarray(at, at + 4)
      const payload = Buffer.from(buf.subarray(at + 4, at + 4 + len))
      for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3]
      buf = buf.subarray(at + 4 + len)

      if (op === 0x8) return conn.close()
      if (op === 0x9) {
        frame(0xa, payload)
        continue
      }
      if (op === 0xa) continue
      if (op !== 0x0 && op !== 0x1 && op !== 0x2) return conn.close(1002)
      parts.push(payload)
      partsLength += payload.length
      if (partsLength > MAX_MESSAGE) return conn.close(1009)
      if (!fin) continue
      const text = Buffer.concat(parts).toString('utf8')
      parts = []
      partsLength = 0
      conn.onMessage(text)
    }
  }

  ;(socket as Socket).setNoDelay?.(true)
  socket.on('data', (d: Buffer) => {
    buf = buf.length ? Buffer.concat([buf, d]) : d
    read()
  })
  socket.on('drain', () => conn.onDrain())
  socket.on('close', drop)
  socket.on('error', drop)
  queueMicrotask(read)
  return conn
}
