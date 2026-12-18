// Word-level marks inside changed lines (src/lib/worddiff.ts).
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import type { DiffLine } from '../shared/types/index.ts'
import { diffWords, escapeHtml, markHtml, wordMarks } from '../src/lib/worddiff.ts'

describe('diffWords', () => {
  it('marks the one word that changed', () => {
    assert.deepEqual(diffWords('const a = 1', 'const a = 2'), [[[10, 11]], [[10, 11]]])
  })

  it('joins neighbouring changed words into one mark', () => {
    assert.deepEqual(diffWords('return foo bar baz', 'return foo qux quux baz'), [[[11, 14]], [[11, 19]]])
  })

  it('marks only the side that has new words', () => {
    assert.deepEqual(diffWords('call(a, b)', 'call(a, b, c)'), [[], [[9, 12]]])
  })

  it('gives up when the lines have almost nothing in common', () => {
    assert.equal(diffWords('import x from "y"', 'return total * 2'), null)
  })

  it('gives up on empty and on very long lines', () => {
    assert.equal(diffWords('', ''), null)
    const long = 'a '.repeat(300)
    assert.equal(diffWords(long, long + 'b'), null)
  })
})

describe('wordMarks', () => {
  const ctx = (text: string): DiffLine => ({ type: 'ctx', oldNo: 1, newNo: 1, text })
  const del = (text: string): DiffLine => ({ type: 'del', oldNo: 1, text })
  const add = (text: string): DiffLine => ({ type: 'add', newNo: 1, text })

  it('pairs each deleted line with the added line in its place', () => {
    const d = del('const a = 1')
    const a = add('const a = 2')
    const marks = wordMarks([ctx('x'), d, a, ctx('y')])
    assert.deepEqual(marks.get(d), [[10, 11]])
    assert.deepEqual(marks.get(a), [[10, 11]])
    assert.equal(marks.size, 2)
  })

  it('leaves extra lines without a partner unmarked', () => {
    const d1 = del('let x = 1')
    const d2 = del('let y = 2')
    const a1 = add('let x = 3')
    const marks = wordMarks([d1, d2, a1])
    assert.ok(marks.has(d1))
    assert.ok(marks.has(a1))
    assert.ok(!marks.has(d2))
  })

  it('marks nothing for lines only added', () => {
    assert.equal(wordMarks([add('one'), add('two')]).size, 0)
  })
})

describe('escapeHtml', () => {
  it('escapes the five special characters', () => {
    assert.equal(escapeHtml(`<a href="x">'&`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;')
  })
})

describe('markHtml', () => {
  it('wraps a range of the text, not of the markup', () => {
    assert.equal(
      markHtml('<span class="k">const</span> x', [[6, 7]], 'add'),
      '<span class="k">const</span> <span class="word-add">x</span>',
    )
  })

  it('closes and reopens a mark around tags so the markup stays well formed', () => {
    assert.equal(
      markHtml('a<b>b</b>c', [[0, 3]], 'del'),
      '<span class="word-del">a</span><b><span class="word-del">b</span></b><span class="word-del">c</span>',
    )
  })

  it('counts an entity as one character', () => {
    assert.equal(markHtml('a&amp;b', [[1, 2]], 'find'), 'a<span class="word-find">&amp;</span>b')
  })

  it('leaves the html alone without marks', () => {
    assert.equal(markHtml('<i>x</i>', [], 'add'), '<i>x</i>')
  })
})
