// Builds the demo workspace the README screenshots are taken in: a home folder of its own with
// ten repositories of a made-up company (acme), their histories by several people, branches,
// changes, stashes, a linked worktree, remotes that are ahead and behind, and Reef's own data
// (folders, to-dos). Nothing in it is real, and nothing outside the folder is read or changed.
//   node scripts/demo/make.mjs <folder>     then: sh scripts/demo/run.sh <folder>
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const root = resolve(process.argv[2] ?? 'demo')
const home = join(root, 'home')
const work = join(home, 'work')
const remotes = join(root, 'remotes')
rmSync(root, { recursive: true, force: true })
mkdirSync(work, { recursive: true })
mkdirSync(remotes, { recursive: true })

writeFileSync(
  join(home, '.gitconfig'),
  `[user]
\tname = Alex Rivera
\temail = alex@acme.dev
[init]
\tdefaultBranch = main
[url "${remotes}/"]
\tinsteadOf = git@github.com:acme/
[advice]
\tdetachedHead = false
`,
)

const ENV = {
  ...process.env,
  HOME: home,
  GIT_CONFIG_NOSYSTEM: '1',
  GIT_CONFIG_GLOBAL: join(home, '.gitconfig'),
}
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim()

const PEOPLE = {
  alex: ['Alex Rivera', 'alex@acme.dev'],
  maya: ['Maya Chen', 'maya@acme.dev'],
  jonas: ['Jonas Weber', 'jonas@acme.dev'],
  priya: ['Priya Nair', 'priya@acme.dev'],
  sam: ['Sam Okafor', 'sam@acme.dev'],
  lena: ['Lena Kowalski', 'lena@acme.dev'],
}
const HOUR = 3600 * 1000
let clock = Date.now() - 12 * 24 * HOUR

function write(dir, files) {
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, path)
    if (text === null) {
      if (existsSync(file)) unlinkSync(file)
      continue
    }
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
}

/** One commit, by one of PEOPLE, some hours after the last. */
function commit(dir, message, files, who = 'alex', hours = 7) {
  write(dir, files)
  clock += hours * HOUR
  const date = new Date(Math.min(clock, Date.now() - 20 * 60 * 1000)).toISOString()
  const [name, email] = PEOPLE[who]
  git(dir, 'add', '-A')
  execFileSync('git', ['commit', '-q', '-m', message], {
    cwd: dir,
    env: {
      ...ENV,
      GIT_AUTHOR_NAME: name,
      GIT_AUTHOR_EMAIL: email,
      GIT_COMMITTER_NAME: name,
      GIT_COMMITTER_EMAIL: email,
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_DATE: date,
    },
  })
}

/** A repository with a GitHub-looking origin that is really a bare repository in remotes/. */
function repo(name) {
  const dir = join(work, name)
  git(remotes, 'init', '-q', '--bare', `${name}.git`)
  mkdirSync(dir, { recursive: true })
  git(dir, 'init', '-q')
  git(dir, 'remote', 'add', 'origin', `git@github.com:acme/${name}.git`)
  return dir
}
const push = (dir, branch = 'main') => git(dir, 'push', '-q', '-u', 'origin', branch)

/** Commits someone else pushed: `dir` is then behind until it pulls. */
function theyPush(name, commits, branch = 'main') {
  const other = join(root, 'others', name)
  rmSync(other, { recursive: true, force: true })
  git(root, 'clone', '-q', '-b', branch, join(remotes, `${name}.git`), other)
  for (const [message, files, who] of commits) commit(other, message, files, who, 3)
  git(other, 'push', '-q', 'origin', branch)
}

const pkg = (name, extra = '') => `{
  "name": "@acme/${name}",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "test": "vitest run",
    "lint": "eslint ."${extra}
  }
}
`

// ---------------------------------------------------------------------------------------------
// acme-web: the shop's front end. On a feature branch, with work in progress to review.

const web = repo('acme-web')
commit(
  web,
  'chore: start the storefront',
  {
    'package.json': pkg('web', ',\n    "storybook": "storybook dev -p 6006"'),
    'README.md': '# acme-web\n\nThe Acme storefront: catalogue, cart and checkout.\n',
    'src/main.tsx': `import { createRoot } from 'react-dom/client'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)
`,
    'src/App.tsx': `import { Cart } from './cart/Cart'
import { Catalogue } from './catalogue/Catalogue'

export function App() {
  return (
    <main className="shop">
      <Catalogue />
      <Cart lines={[]} />
    </main>
  )
}
`,
  },
  'maya',
)
commit(
  web,
  'feat: cart with line totals',
  {
    'src/cart/total.ts': `export interface Line {
  sku: string
  name: string
  price: number
  quantity: number
}

export const subtotal = (lines: Line[]) => lines.reduce((sum, l) => sum + l.price * l.quantity, 0)

export function totalLabel(lines: Line[]): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(subtotal(lines))
}
`,
    'src/cart/Cart.tsx': `import { totalLabel, type Line } from './total'

export function Cart({ lines }: { lines: Line[] }) {
  return (
    <aside className="cart">
      <h2>Your cart</h2>
      <ul>
        {lines.map((l) => (
          <li key={l.sku}>
            {l.quantity} × {l.name}
          </li>
        ))}
      </ul>
      <p className="total">{totalLabel(lines)}</p>
    </aside>
  )
}
`,
  },
  'maya',
)
commit(
  web,
  'feat: catalogue grid with filters',
  {
    'src/catalogue/Catalogue.tsx': `import { useProducts } from './useProducts'
import { ProductCard } from './ProductCard'

export function Catalogue() {
  const { products, filter, setFilter } = useProducts()
  return (
    <section className="catalogue">
      <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search products" />
      <div className="grid">
        {products.map((p) => (
          <ProductCard key={p.sku} product={p} />
        ))}
      </div>
    </section>
  )
}
`,
    'src/catalogue/ProductCard.tsx': `export function ProductCard({ product }: { product: { sku: string; name: string; price: number } }) {
  return (
    <article className="card">
      <h3>{product.name}</h3>
      <p>{product.price.toFixed(2)}</p>
    </article>
  )
}
`,
    'src/catalogue/useProducts.ts': `import { useEffect, useState } from 'react'
import { api } from '../api/client'

export function useProducts() {
  const [all, setAll] = useState<{ sku: string; name: string; price: number }[]>([])
  const [filter, setFilter] = useState('')
  useEffect(() => {
    void api.products().then(setAll)
  }, [])
  const products = all.filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()))
  return { products, filter, setFilter }
}
`,
    'src/api/client.ts': `const BASE = import.meta.env.VITE_API_URL ?? 'https://api.acme.dev'

async function get<T>(path: string): Promise<T> {
  const res = await fetch(BASE + path, { credentials: 'include' })
  if (!res.ok) throw new Error(\`\${path}: \${res.status}\`)
  return (await res.json()) as T
}

export const api = {
  products: () => get<{ sku: string; name: string; price: number }[]>('/products'),
  cart: () => get<{ lines: unknown[] }>('/cart'),
}
`,
  },
  'jonas',
)
commit(
  web,
  'fix: keep the search when the page reloads',
  {
    'src/catalogue/useProducts.ts': `import { useEffect, useState } from 'react'
import { api } from '../api/client'

export function useProducts() {
  const [all, setAll] = useState<{ sku: string; name: string; price: number }[]>([])
  const [filter, setFilter] = useState(() => new URLSearchParams(location.search).get('q') ?? '')
  useEffect(() => {
    void api.products().then(setAll)
  }, [])
  useEffect(() => {
    const url = new URL(location.href)
    url.searchParams.set('q', filter)
    history.replaceState(null, '', url)
  }, [filter])
  const products = all.filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()))
  return { products, filter, setFilter }
}
`,
  },
  'priya',
)
commit(
  web,
  'feat: checkout page with address form',
  {
    'src/checkout/Checkout.tsx': `import { AddressForm } from './AddressForm'

export function Checkout() {
  return (
    <section className="checkout">
      <h1>Checkout</h1>
      <AddressForm />
      <button type="submit">Place order</button>
    </section>
  )
}
`,
    'src/checkout/AddressForm.tsx': `export function AddressForm() {
  return (
    <fieldset>
      <label>Name <input name="name" autoComplete="name" /></label>
      <label>Street <input name="street" autoComplete="street-address" /></label>
      <label>City <input name="city" autoComplete="address-level2" /></label>
      <label>Postcode <input name="postcode" autoComplete="postal-code" /></label>
    </fieldset>
  )
}
`,
  },
  'maya',
)
commit(
  web,
  'test: cart totals',
  {
    'src/cart/total.test.ts': `import { expect, it } from 'vitest'
import { subtotal } from './total'

it('adds up every line', () => {
  expect(subtotal([{ sku: 'a', name: 'Mug', price: 12, quantity: 2 }])).toBe(24)
})
`,
  },
  'sam',
)
commit(
  web,
  'chore: storybook for the cart',
  { '.storybook/main.ts': "export default { stories: ['../src/**/*.stories.tsx'] }\n" },
  'jonas',
)
commit(
  web,
  'fix: totals in euros for EU shoppers',
  {
    'src/cart/total.ts': `export interface Line {
  sku: string
  name: string
  price: number
  quantity: number
}

export const subtotal = (lines: Line[]) => lines.reduce((sum, l) => sum + l.price * l.quantity, 0)

const money = (amount: number, currency = 'USD') =>
  new Intl.NumberFormat(navigator.language, { style: 'currency', currency }).format(amount)

export function totalLabel(lines: Line[], currency = 'USD'): string {
  return money(subtotal(lines), currency)
}
`,
  },
  'lena',
)
push(web)
git(web, 'tag', 'v1.4.0')
git(web, 'push', '-q', 'origin', 'v1.4.0')

git(web, 'switch', '-q', '-c', 'feature/WEB-142-discount-codes')
commit(web, 'feat: discount codes in the cart (WEB-142)', {
  'src/cart/discount.ts': `export type Discount = { code: string; percent: number; cap?: number }

const CODES: Record<string, Discount> = {
  WELCOME10: { code: 'WELCOME10', percent: 10 },
  BIG20: { code: 'BIG20', percent: 20, cap: 50 },
}

export function findDiscount(code: string): Discount | null {
  return CODES[code.trim().toUpperCase()] ?? null
}
`,
})
commit(web, 'feat: apply the discount to the total', {
  'src/cart/total.ts': `import type { Discount } from './discount'

export interface Line {
  sku: string
  name: string
  price: number
  quantity: number
}

export const subtotal = (lines: Line[]) => lines.reduce((sum, l) => sum + l.price * l.quantity, 0)

const money = (amount: number, currency = 'USD') =>
  new Intl.NumberFormat(navigator.language, { style: 'currency', currency }).format(amount)

export function discountOf(lines: Line[], discount: Discount | null): number {
  if (!discount) return 0
  const off = (subtotal(lines) * discount.percent) / 100
  return discount.cap ? Math.min(off, discount.cap) : off
}

export function totalLabel(lines: Line[], discount: Discount | null = null, currency = 'USD'): string {
  return money(subtotal(lines) - discountOf(lines, discount), currency)
}
`,
})
push(web, 'feature/WEB-142-discount-codes')
// in progress, not committed: what the Changes tab shows
write(web, {
  'src/cart/Cart.tsx': `import { useState } from 'react'
import { DiscountField } from './DiscountField'
import { discountOf, totalLabel, type Line } from './total'
import type { Discount } from './discount'

export function Cart({ lines }: { lines: Line[] }) {
  const [discount, setDiscount] = useState<Discount | null>(null)
  return (
    <aside className="cart">
      <h2>Your cart</h2>
      <ul>
        {lines.map((l) => (
          <li key={l.sku}>
            {l.quantity} × {l.name}
          </li>
        ))}
      </ul>
      <DiscountField onApply={setDiscount} />
      {discount && (
        <p className="discount">
          {discount.code}: −{discountOf(lines, discount).toFixed(2)}
        </p>
      )}
      <p className="total">{totalLabel(lines, discount)}</p>
    </aside>
  )
}
`,
  'src/cart/DiscountField.tsx': `import { useState } from 'react'
import { findDiscount, type Discount } from './discount'

export function DiscountField({ onApply }: { onApply: (d: Discount | null) => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  function apply() {
    const found = findDiscount(code)
    setError(found ? '' : 'This code does not exist or has expired')
    onApply(found)
  }

  return (
    <form className="discount-field" onSubmit={(e) => (e.preventDefault(), apply())}>
      <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Discount code" />
      <button type="submit">Apply</button>
      {error && <p role="alert">{error}</p>}
    </form>
  )
}
`,
  'src/cart/discount.ts': `export type Discount = { code: string; percent: number; cap?: number; expires?: string }

const CODES: Record<string, Discount> = {
  WELCOME10: { code: 'WELCOME10', percent: 10 },
  BIG20: { code: 'BIG20', percent: 20, cap: 50 },
  SPRING15: { code: 'SPRING15', percent: 15, expires: '2027-05-31' },
}

export function findDiscount(code: string, today = new Date()): Discount | null {
  const found = CODES[code.trim().toUpperCase()]
  if (!found) return null
  // TODO: load codes from the API instead of this list
  if (found.expires && new Date(found.expires) < today) return null
  return found
}
`,
  'src/cart/cart.css': `.discount-field {
  display: flex;
  gap: 8px;
}

.discount {
  color: var(--green-700);
}
`,
})
// a stash, and others who pushed to main meanwhile
write(web, {
  'src/checkout/Checkout.tsx':
    "import { AddressForm } from './AddressForm'\n\n// WIP: payment step\nexport function Checkout() {\n  return null\n}\n",
})
git(web, 'stash', 'push', '-q', '-m', 'payment step, not ready', '--', 'src/checkout/Checkout.tsx')
theyPush('acme-web', [
  ['fix: product cards keep their height', { 'src/catalogue/card.css': '.card {\n  min-height: 240px;\n}\n' }, 'jonas'],
  [
    'chore: bump vite to 7.1',
    { 'package.json': pkg('web', ',\n    "storybook": "storybook dev -p 6006",\n    "preview": "vite preview"') },
    'sam',
  ],
])
git(web, 'fetch', '-q')
// a Copilot task folder next to it
git(
  web,
  'worktree',
  'add',
  '-q',
  '-b',
  'copilot/discount-tests',
  join(work, 'acme-web--copilot-discount-tests'),
  'feature/WEB-142-discount-codes',
)

// ---------------------------------------------------------------------------------------------
// acme-api: one commit not pushed yet.

const api = repo('acme-api')
commit(
  api,
  'chore: fastify server',
  {
    'package.json': pkg('api'),
    'src/server.ts': `import Fastify from 'fastify'
import { products } from './routes/products'
import { cart } from './routes/cart'

const app = Fastify({ logger: true })
app.register(products, { prefix: '/products' })
app.register(cart, { prefix: '/cart' })
await app.listen({ port: Number(process.env.PORT ?? 3000) })
`,
    'src/routes/products.ts':
      "export async function products(app) {\n  app.get('/', async () => app.db.products.all())\n}\n",
    'src/routes/cart.ts':
      "export async function cart(app) {\n  app.get('/', async (req) => app.db.carts.of(req.user))\n}\n",
  },
  'jonas',
)
commit(
  api,
  'feat: rate limit the public routes',
  { 'src/plugins/rateLimit.ts': "export const rateLimit = { max: 100, timeWindow: '1 minute' }\n" },
  'priya',
)
commit(
  api,
  'feat: orders endpoint',
  {
    'src/routes/orders.ts':
      "export async function orders(app) {\n  app.post('/', async (req) => app.db.orders.create(req.user, req.body))\n}\n",
  },
  'jonas',
)
commit(
  api,
  'fix: 404 instead of 500 for an unknown product',
  {
    'src/routes/products.ts':
      "export async function products(app) {\n  app.get('/', async () => app.db.products.all())\n  app.get('/:sku', async (req, reply) => (await app.db.products.find(req.params.sku)) ?? reply.code(404).send())\n}\n",
  },
  'sam',
)
push(api)
for (const b of ['feature/API-77-webhooks', 'fix/API-81-cors-preflight', 'chore/node-24']) {
  git(api, 'branch', b)
}
commit(api, 'feat: discount codes endpoint (WEB-142)', {
  'src/routes/discounts.ts':
    "export async function discounts(app) {\n  app.get('/:code', async (req, reply) => (await app.db.discounts.find(req.params.code)) ?? reply.code(404).send())\n}\n",
})

// ---------------------------------------------------------------------------------------------
// billing-service (Go): a fix in progress, and behind main.

const billing = repo('billing-service')
commit(
  billing,
  'chore: billing service',
  {
    'go.mod': 'module github.com/acme/billing-service\n\ngo 1.23\n',
    'invoice/invoice.go': `package invoice

type Line struct {
\tDescription string
\tCents       int64
\tQuantity    int64
}

func Total(lines []Line) int64 {
\tvar sum int64
\tfor _, l := range lines {
\t\tsum += l.Cents * l.Quantity
\t}
\treturn sum
}
`,
  },
  'lena',
)
commit(
  billing,
  'feat: VAT per country',
  {
    'invoice/vat.go':
      'package invoice\n\nvar VAT = map[string]float64{"DE": 0.19, "FR": 0.20, "NL": 0.21, "PL": 0.23}\n',
  },
  'lena',
)
commit(
  billing,
  'feat: invoices as PDF',
  { 'pdf/render.go': 'package pdf\n\n// Render draws an invoice.\nfunc Render() {}\n' },
  'jonas',
)
push(billing)
git(billing, 'switch', '-q', '-c', 'fix/BILL-87-rounding')
write(billing, {
  'invoice/vat.go': `package invoice

import "math"

var VAT = map[string]float64{"DE": 0.19, "FR": 0.20, "NL": 0.21, "PL": 0.23}

// WithVAT rounds half to even, as the tax office does, instead of always up.
func WithVAT(cents int64, country string) int64 {
\treturn int64(math.RoundToEven(float64(cents) * (1 + VAT[country])))
}
`,
  'invoice/vat_test.go': `package invoice

import "testing"

func TestWithVATRoundsHalfToEven(t *testing.T) {
\tif got := WithVAT(250, "DE"); got != 298 {
\t\tt.Fatalf("got %d", got)
\t}
}
`,
})
theyPush('billing-service', [
  [
    'feat: credit notes',
    { 'invoice/credit.go': 'package invoice\n\n// Credit is a negative invoice.\ntype Credit struct{}\n' },
    'lena',
  ],
  [
    'fix: euro sign in the PDF header',
    { 'pdf/render.go': 'package pdf\n\n// Render draws an invoice, with € in the header.\nfunc Render() {}\n' },
    'jonas',
  ],
  ['chore: go 1.24', { 'go.mod': 'module github.com/acme/billing-service\n\ngo 1.24\n' }, 'sam'],
])
git(billing, 'fetch', '-q')

// ---------------------------------------------------------------------------------------------
// design-system: up to date, released.

const ds = repo('design-system')
commit(
  ds,
  'chore: tokens and button',
  {
    'package.json': pkg('design-system'),
    'src/tokens.css': ':root {\n  --green-700: #15803d;\n  --radius: 8px;\n}\n',
    'src/Button.tsx': 'export const Button = (p) => <button className="btn" {...p} />\n',
  },
  'priya',
)
commit(
  ds,
  'feat: dialog',
  { 'src/Dialog.tsx': 'export const Dialog = ({ children }) => <dialog open>{children}</dialog>\n' },
  'priya',
)
commit(
  ds,
  'feat: dark theme',
  {
    'src/tokens.css':
      ':root {\n  --green-700: #15803d;\n  --radius: 8px;\n}\n\n[data-theme="dark"] {\n  --green-700: #4ade80;\n}\n',
  },
  'maya',
)
push(ds)
for (const t of ['v2.2.0', 'v2.3.0']) git(ds, 'tag', t)
git(ds, 'push', '-q', 'origin', '--tags')

// ---------------------------------------------------------------------------------------------
// mobile-app: feature branch with one change, ahead of its remote branch.

const mobile = repo('mobile-app')
commit(
  mobile,
  'chore: expo app',
  { 'package.json': pkg('mobile'), 'app/index.tsx': 'export default function Home() {\n  return null\n}\n' },
  'sam',
)
commit(
  mobile,
  'feat: product list',
  { 'app/products.tsx': 'export default function Products() {\n  return null\n}\n' },
  'sam',
)
push(mobile)
git(mobile, 'switch', '-q', '-c', 'feature/APP-311-offline-cart')
commit(
  mobile,
  'feat: keep the cart when offline',
  {
    'lib/offlineCart.ts':
      "import AsyncStorage from '@react-native-async-storage/async-storage'\n\nexport const saveCart = (cart: unknown) => AsyncStorage.setItem('cart', JSON.stringify(cart))\n",
  },
  'sam',
)
push(mobile, 'feature/APP-311-offline-cart')
commit(
  mobile,
  'feat: sync the cart when back online',
  { 'lib/sync.ts': 'export async function syncCart() {}\n' },
  'sam',
)
write(mobile, {
  'lib/sync.ts':
    "import NetInfo from '@react-native-community/netinfo'\n\n// FIXME: retries forever when the API is down\nexport async function syncCart() {\n  const state = await NetInfo.fetch()\n  if (!state.isConnected) return\n}\n",
})

// ---------------------------------------------------------------------------------------------
// infra, docs-site, data-pipeline, auth-gateway, analytics-dashboard

const infra = repo('infra')
commit(
  infra,
  'chore: terraform for staging',
  { 'staging/main.tf': 'module "api" {\n  source = "../modules/service"\n  name   = "acme-api"\n}\n' },
  'lena',
)
commit(
  infra,
  'feat: production',
  {
    'production/main.tf':
      'module "api" {\n  source   = "../modules/service"\n  name     = "acme-api"\n  replicas = 3\n}\n',
  },
  'lena',
)
push(infra)

const docs = repo('docs-site')
commit(
  docs,
  'docs: getting started',
  {
    'docs/index.md': '# Acme developer docs\n\nStart with the [API guide](api.md).\n',
    'docs/api.md': '# API\n\nEvery request needs a token.\n',
  },
  'priya',
)
push(docs)
write(docs, { 'docs/discounts.md': '# Discount codes\n\n`GET /discounts/:code` answers with the discount, or 404.\n' })

const data = repo('data-pipeline')
commit(
  data,
  'chore: airflow dags',
  {
    'dags/daily_sales.py': 'from airflow import DAG\n\nwith DAG("daily_sales", schedule="@daily") as dag:\n    pass\n',
  },
  'jonas',
)
push(data)
theyPush('data-pipeline', [
  ['feat: weekly cohort report', { 'dags/cohorts.py': 'from airflow import DAG\n' }, 'priya'],
  [
    'fix: timezone of the daily run',
    {
      'dags/daily_sales.py':
        'from airflow import DAG\n\nwith DAG("daily_sales", schedule="0 2 * * *") as dag:\n    pass\n',
    },
    'jonas',
  ],
  ['chore: python 3.13', { 'pyproject.toml': '[project]\nrequires-python = ">=3.13"\n' }, 'sam'],
  ['feat: refunds table', { 'dags/refunds.py': 'from airflow import DAG\n' }, 'priya'],
])
git(data, 'fetch', '-q')

const auth = repo('auth-gateway')
commit(auth, 'chore: oidc gateway', { 'src/index.ts': "export const issuer = 'https://login.acme.dev'\n" }, 'priya')
push(auth)
commit(auth, 'feat: refresh tokens rotate', { 'src/refresh.ts': 'export function rotate() {}\n' })
commit(auth, 'fix: shorter session for admins', { 'src/session.ts': 'export const ADMIN_TTL = 15 * 60\n' })
theyPush('auth-gateway', [
  ['chore: log failed logins', { 'src/log.ts': 'export const logFailed = () => {}\n' }, 'lena'],
])
git(auth, 'fetch', '-q')

const dash = repo('analytics-dashboard')
commit(
  dash,
  'chore: dashboard',
  { 'package.json': pkg('dashboard'), 'src/App.tsx': 'export const App = () => null\n' },
  'maya',
)
push(dash)

// ---------------------------------------------------------------------------------------------
// Reef's own data: the folder it scans, and to-dos.

const reefHome = join(home, '.reef')
mkdirSync(reefHome, { recursive: true, mode: 0o700 })
writeFileSync(
  join(reefHome, 'config.json'),
  JSON.stringify({ roots: [work], fetchEvery: 0, snapshotEvery: 0, repos: {} }, null, 2),
)
const ago = (h) => new Date(Date.now() - h * HOUR).toISOString()
writeFileSync(
  join(reefHome, 'todos.json'),
  JSON.stringify(
    [
      { id: 't1', text: 'Review the WEB-142 discount PR before standup', done: false, createdAt: ago(3) },
      { id: 't2', text: 'Ask Priya about the empty cart state in the design system', done: false, createdAt: ago(20) },
      { id: 't3', text: 'Rotate the staging database password', done: false, createdAt: ago(30) },
      { id: 't4', text: 'Write the release notes for 1.5', done: false, createdAt: ago(48) },
      { id: 't5', text: 'Pair with Sam on offline sync', done: true, createdAt: ago(70), doneAt: ago(5) },
    ],
    null,
    2,
  ),
)
console.log(`Demo workspace in ${root}`)
