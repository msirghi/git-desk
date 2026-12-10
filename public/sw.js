// Git Desk runs on your own machine, so nothing is cached: every request goes to the
// local server. The worker only makes the app installable and explains what to do when
// the server is not running.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

const OFFLINE = `<!doctype html><meta charset="utf-8"><title>Git Desk</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<body style="font:15px system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#888;background:#0e0e11">
<div style="text-align:center"><p style="color:#ececf1;font-size:17px">Git Desk is not running</p>
<p>Start it in a terminal with <code style="color:#818cf8">git-desk</code>, then reload this window.</p>
<button onclick="location.reload()" style="margin-top:8px;padding:6px 14px;border-radius:6px;border:1px solid #34343d;background:#16161a;color:#ececf1;font:inherit;cursor:pointer">Reload</button></div></body>`

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }),
    ),
  )
})
