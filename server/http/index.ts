// The local HTTP server: who may call it, static files for the UI, and the WebSocket the
// terminals use. The routes themselves are in ../routes.
export { startServer } from './server.ts'
export { isOurServer, loginQuery } from './login.ts'
