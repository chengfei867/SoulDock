// Only needed if the original vector icon changes.
import { chromium } from 'playwright'
import { readFileSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {},
)
const folder = 'dist/SoulDock.iconset'
mkdirSync(folder, { recursive: true })
try {
  const p = await browser.newPage({ viewport: { width: 1024, height: 1024 } })
  await p.setContent('<style>body{margin:0}</style>' + readFileSync('resources/mark.svg', 'utf8'))
  const src = folder + '/icon_512x512@2x.png'
  await p.screenshot({ omitBackground: true, path: src })
  for (const size of [16, 32, 128, 256, 512])
    for (const scale of [1, 2]) {
      if (size * scale === 1024) continue
      execFileSync('sips', [
        '-z',
        String(size * scale),
        String(size * scale),
        src,
        '--out',
        folder + '/icon_' + size + 'x' + size + (scale === 1 ? '' : '@2x') + '.png',
      ])
    }
  execFileSync('iconutil', ['-c', 'icns', '-o', 'resources/SoulDock.icns', folder])
} finally {
  await browser.close()
}
