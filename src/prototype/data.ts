// PROTOTYPE — mock data only. Nothing here talks to git.

export type LineType = 'ctx' | 'add' | 'del'
export interface DiffLine {
  type: LineType
  oldNo?: number
  newNo?: number
  text: string
}
export interface Hunk {
  header: string
  lines: DiffLine[]
}
export type FileStatus = 'modified' | 'added' | 'deleted'
export interface FileChange {
  path: string
  status: FileStatus
  additions: number
  deletions: number
  hunks: Hunk[]
  reviewed: boolean
}
export interface Commit {
  hash: string
  message: string
  author: string
  when: string
  refs: string[]
}
export type SyncOp = 'fetch' | 'pull' | 'push'
export interface Repo {
  id: string
  name: string
  path: string
  branch: string
  base: string
  ahead: number
  behind: number
  lastFetched: string
  busy: SyncOp | null
  changes: FileChange[]
  commits: Commit[]
}

function parseHunk(src: string): Hunk {
  const [header, ...body] = src.trim().split('\n')
  const m = /@@ -(\d+)(?:,\d+)? \+(\d+)/.exec(header)
  let oldNo = Number(m?.[1] ?? 1)
  let newNo = Number(m?.[2] ?? 1)
  const lines: DiffLine[] = body.map((raw) => {
    const sign = raw[0]
    const text = raw.slice(1)
    if (sign === '+') return { type: 'add', newNo: newNo++, text }
    if (sign === '-') return { type: 'del', oldNo: oldNo++, text }
    return { type: 'ctx', oldNo: oldNo++, newNo: newNo++, text }
  })
  return { header, lines }
}

function file(path: string, status: FileStatus, ...hunks: string[]): FileChange {
  const parsed = hunks.map(parseHunk)
  const all = parsed.flatMap((h) => h.lines)
  return {
    path,
    status,
    additions: all.filter((l) => l.type === 'add').length,
    deletions: all.filter((l) => l.type === 'del').length,
    hunks: parsed,
    reviewed: false,
  }
}

let seed = 7
function hash(): string {
  let out = ''
  for (let i = 0; i < 40; i++) {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9) | 0
    out += '0123456789abcdef'[(seed >>> 12) & 15]
  }
  return out
}

const AUTHORS = ['you', 'Anna K.', 'Copilot', 'Dmitri P.', 'Lena V.']
const WHEN = ['12 min ago', '1 h ago', '3 h ago', 'yesterday', '2 days ago', '3 days ago', '5 days ago', 'last week', '2 weeks ago', '3 weeks ago']

function commits(messages: string[], refsAt: Record<number, string[]>): Commit[] {
  return messages.map((message, i) => ({
    hash: hash(),
    message,
    author: AUTHORS[(i * 3 + message.length) % AUTHORS.length],
    when: WHEN[Math.min(i, WHEN.length - 1)],
    refs: refsAt[i] ?? [],
  }))
}

export const INITIAL_REPOS: Repo[] = [
  {
    id: 'checkout-web',
    name: 'checkout-web',
    path: '~/work/checkout-web',
    branch: 'feature/saved-cards',
    base: 'main',
    ahead: 2,
    behind: 3,
    lastFetched: '25 min ago',
    busy: null,
    changes: [
      file(
        'src/features/payment/SavedCards.tsx',
        'modified',
        `@@ -12,9 +12,14 @@ export function SavedCards({ cards }: SavedCardsProps) {
   const [selected, setSelected] = useState<string | null>(null)
-  const visible = cards
+  const visible = cards.filter((card) => !card.expired)
+  const hasExpired = visible.length < cards.length

   return (
     <section className="saved-cards">
-      <h2>Saved cards</h2>
+      <h2>Pay with a saved card</h2>
+      {hasExpired && (
+        <p className="hint">Expired cards are hidden.</p>
+      )}
       <ul>
         {visible.map((card) => (`,
        `@@ -41,6 +46,7 @@ export function SavedCards({ cards }: SavedCardsProps) {
           onSelect={() => setSelected(card.id)}
+          aria-pressed={selected === card.id}
         />
       ))}
     </ul>`,
      ),
      file(
        'src/features/payment/cardUtils.ts',
        'modified',
        `@@ -1,8 +1,12 @@
 import type { Card } from './types'

-export function maskNumber(n: string) {
-  return '**** ' + n.slice(-4)
+export function maskNumber(number: string): string {
+  return \`•••• \${number.slice(-4)}\`
+}
+
+export function isExpired(card: Card, now = new Date()): boolean {
+  return new Date(card.expYear, card.expMonth) <= now
 }`,
      ),
      file(
        'src/features/payment/cardUtils.test.ts',
        'added',
        `@@ -0,0 +1,11 @@
+import { describe, expect, it } from 'vitest'
+import { isExpired, maskNumber } from './cardUtils'
+
+describe('cardUtils', () => {
+  it('masks all but the last four digits', () => {
+    expect(maskNumber('4242424242424242')).toBe('•••• 4242')
+  })
+  it('treats a past month as expired', () => {
+    expect(isExpired({ expYear: 2020, expMonth: 1 } as never)).toBe(true)
+  })
+})`,
      ),
      file(
        'src/features/payment/legacyCards.ts',
        'deleted',
        `@@ -1,5 +0,0 @@
-// Old card list, replaced by SavedCards
-export function renderCards(cards) {
-  return cards.map((c) => '<li>' + c.number + '</li>').join('')
-}
-`,
      ),
    ],
    commits: commits(
      [
        'feat(payment): hide expired saved cards',
        'feat(payment): saved cards list',
        'Merge pull request #482 from release/2.14',
        'fix(cart): round totals before tax',
        'chore: bump react to 19.3',
        'feat(cart): promo code field',
        'fix(checkout): keep address on back navigation',
        'refactor(payment): split PaymentForm',
        'test(cart): cover empty cart',
        'docs: checkout flow diagram',
        'fix(i18n): Romanian plural forms',
        'feat(checkout): Apple Pay button',
      ],
      { 0: ['HEAD', 'feature/saved-cards'], 2: ['origin/main', 'main'], 4: ['v2.14.0'] },
    ),
  },
  {
    id: 'payments-api',
    name: 'payments-api',
    path: '~/work/payments-api',
    branch: 'main',
    base: 'main',
    ahead: 0,
    behind: 0,
    lastFetched: '25 min ago',
    busy: null,
    changes: [
      file(
        'internal/refunds/service.go',
        'modified',
        `@@ -58,7 +58,11 @@ func (s *Service) Refund(ctx context.Context, req RefundRequest) error {
 	if req.Amount <= 0 {
 		return ErrInvalidAmount
 	}
-	return s.gateway.Refund(ctx, req.PaymentID, req.Amount)
+	if err := s.gateway.Refund(ctx, req.PaymentID, req.Amount); err != nil {
+		return fmt.Errorf("refund %s: %w", req.PaymentID, err)
+	}
+	s.events.Publish(RefundIssued{PaymentID: req.PaymentID, Amount: req.Amount})
+	return nil
 }`,
      ),
    ],
    commits: commits(
      [
        'feat(refunds): partial refunds',
        'fix(webhooks): verify signature before parsing',
        'chore(deps): bump pgx to v5.7',
        'feat(ledger): daily reconciliation job',
        'refactor: move gateway client to internal/',
        'fix(refunds): idempotency key collision',
        'ci: cache go modules',
        'feat(api): /v2/payments list endpoint',
      ],
      { 0: ['HEAD', 'main', 'origin/main'], 3: ['v1.9.0'] },
    ),
  },
  {
    id: 'design-system',
    name: 'design-system',
    path: '~/work/design-system',
    branch: 'main',
    base: 'main',
    ahead: 0,
    behind: 7,
    lastFetched: '2 h ago',
    busy: null,
    changes: [],
    commits: commits(
      [
        'feat(button): loading state',
        'fix(tokens): dark mode contrast for muted text',
        'feat(dialog): focus trap',
        'chore: storybook 9',
        'feat(table): sticky header',
        'fix(input): caret jumps on controlled value',
      ],
      { 0: ['HEAD', 'main', 'origin/main'] },
    ),
  },
  {
    id: 'mobile-app',
    name: 'mobile-app',
    path: '~/work/mobile-app',
    branch: 'fix/push-tokens',
    base: 'develop',
    ahead: 1,
    behind: 0,
    lastFetched: '1 day ago',
    busy: null,
    changes: [
      file(
        'app/notifications/registerToken.ts',
        'modified',
        `@@ -20,6 +20,9 @@ export async function registerToken(userId: string) {
   const token = await messaging.getToken()
-  await api.post('/devices', { userId, token })
+  if (!token) return
+  const previous = await storage.get('pushToken')
+  if (previous === token) return
+  await api.post('/devices', { userId, token })
+  await storage.set('pushToken', token)
 }`,
      ),
      file(
        'app/notifications/registerToken.test.ts',
        'modified',
        `@@ -30,3 +30,10 @@ describe('registerToken', () => {
     expect(api.post).toHaveBeenCalledOnce()
   })
+
+  it('skips the request when the token did not change', async () => {
+    storage.get.mockResolvedValue('abc')
+    messaging.getToken.mockResolvedValue('abc')
+    await registerToken('u1')
+    expect(api.post).not.toHaveBeenCalled()
+  })
 })`,
      ),
    ],
    commits: commits(
      [
        'fix(push): do not re-register an unchanged token',
        'Merge branch develop into fix/push-tokens',
        'feat(onboarding): skip button',
        'fix(android): back button on modal screens',
        'chore: expo sdk 54',
        'feat(profile): avatar upload',
        'fix(ios): keyboard covers the input',
      ],
      { 0: ['HEAD', 'fix/push-tokens'], 1: ['origin/develop', 'develop'] },
    ),
  },
  {
    id: 'infra',
    name: 'infra-terraform',
    path: '~/work/infra-terraform',
    branch: 'main',
    base: 'main',
    ahead: 0,
    behind: 0,
    lastFetched: '25 min ago',
    busy: null,
    changes: [],
    commits: commits(
      [
        'feat(rds): enable performance insights',
        'fix(iam): narrow S3 policy for ci role',
        'chore: terraform 1.11',
        'feat(vpc): second NAT gateway',
      ],
      { 0: ['HEAD', 'main', 'origin/main'] },
    ),
  },
]
