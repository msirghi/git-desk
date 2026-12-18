// Reef runs on your own machine, so nothing is cached: every request goes to the
// local server. The worker only makes the app installable and explains what to do when
// the server is not running.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

// Start: the reef://start link the installed Reef registers with the system (it starts
// Reef in the background). The page then looks for the server every 2 seconds and opens
// the app as soon as it answers.
const OFFLINE = `<!doctype html><meta charset="utf-8"><title>Reef</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
body{font:15px system-ui;display:grid;place-items:center;height:100vh;margin:0;color:#8b8b96;background:#0e0e11}
main{text-align:center;max-width:420px;padding:24px}
h1{color:#ececf1;font-size:17px;font-weight:600;margin:0 0 8px}
p{margin:6px 0;line-height:1.5}
.start{display:inline-block;margin:14px 0 6px;padding:7px 16px;border-radius:7px;background:#0f766e;color:#fff;text-decoration:none;font-weight:500}
.start:hover{background:#115e59}
code{color:#5eead4;font:13px ui-monospace,monospace}
button{padding:2px 8px;border-radius:5px;border:1px solid #34343d;background:#16161a;color:#ececf1;font:12px system-ui;cursor:pointer;margin-left:6px}
.wait{margin-top:18px;font-size:13px;color:#5c5c66}
.dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:#5c5c66;margin-right:6px;animation:p 1.4s infinite}
@keyframes p{50%{opacity:.25}}
</style>
<main>
<h1>Reef is not running</h1>
<a class="start" href="reef://start">Start Reef</a>
<p>Or run <code>reef</code> in a terminal<button id="copy">Copy</button></p>
<p class="wait"><span class="dot"></span>This page opens Reef as soon as it is running.</p>
</main>
<script>
document.getElementById('copy').onclick = (e) => {
  navigator.clipboard.writeText('reef').then(() => (e.target.textContent = 'Copied'))
}
setInterval(() => {
  fetch('/', { method: 'HEAD', cache: 'no-store' }).then(() => location.reload(), () => {})
}, 2000)
</script>`

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } }),
    ),
  )
})
