import { build } from 'esbuild'
import { mkdir, copyFile } from 'node:fs/promises'
const outdir = 'dist/web'
await mkdir(outdir, { recursive: true })
await build({
  entryPoints: ['web/app.js'],
  outdir,
  platform: 'browser',
  bundle: true,
  format: 'iife',
  minify: true,
  legalComments: 'eof',
  target: 'safari17',
  logLevel: 'info',
  charset: 'utf8',
})
await copyFile('web/index.html', outdir + '/index.html')
