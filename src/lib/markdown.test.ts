import { expect, it } from 'vitest'
import { renderMarkdown, showExternalImage } from './markdown'

it('holds pictures from the web behind a button and loads them without a referrer', async () => {
  const html = await renderMarkdown('![logo](https://img.example.com/a.png) ![x](//cdn.example.com/b.png)')
  const box = document.createElement('div')
  box.innerHTML = html
  expect(box.querySelector('img')).toBeNull()
  const buttons = box.querySelectorAll<HTMLButtonElement>('button.md-ext-img')
  expect(buttons).toHaveLength(2)
  expect(buttons[0].textContent).toBe('Show image “logo” from img.example.com')
  showExternalImage(buttons[0])
  const img = box.querySelector('img')!
  expect(img.getAttribute('src')).toBe('https://img.example.com/a.png')
  expect(img.referrerPolicy).toBe('no-referrer')
})

it('keeps repository pictures and drops styles, scripts and media that could load by themselves', async () => {
  const html = await renderMarkdown(
    '![a](docs/a.png)\n\n<p style="background:url(https://t.example.com/x)">hi</p><script>alert(1)</script>' +
      '<video poster="https://t.example.com/p.png"></video><img src="x.png" srcset="https://t.example.com/2x.png 2x">',
    { repoId: '0123456789', path: 'README.md' },
  )
  expect(html).toContain('/api/repos/0123456789/raw?path=docs%2Fa.png')
  expect(html).not.toContain('t.example.com')
  expect(html).not.toContain('<script')
  expect(html).not.toContain('style=')
})
