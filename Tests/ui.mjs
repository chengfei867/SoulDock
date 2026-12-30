import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'

const browser = await chromium.launch({
  channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1140, height: 742 } })
const failures = []
page.setDefaultTimeout(8000)
page.on('pageerror', e => failures.push(e.message))
page.on('console', msg => {
  if (msg.type() === 'error') failures.push(msg.text())
})
await page.addInitScript(() => {
  const library = new Map(),
    art = new Map()
  let conn = { model: '', models: [], base: '' }
  let stopping
  window.messages = []
  const emit = (type, data = {}) => window.receive({ type, ...data })
  function rig() {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 160
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ff4a22'
    ctx.fillRect(24, 10, 124, 132)
    ctx.fillStyle = 'white'
    ctx.fillRect(56, 54, 48, 8)
    return {
      textures: { 'face.png': canvas.toDataURL() },
      rig: {
        schema: 2,
        format: 4,
        modelName: 'sample',
        canvasWidth: 160,
        canvasHeight: 160,
        headPivot: [80, 80],
        neckPivot: [80, 108],
        eyeLCenter: [58, 59],
        eyeRCenter: [108, 59],
        mouthCenter: [80, 92],
        parts: [
          {
            id: 'face_base',
            group: 'face',
            src: 'face.png',
            bounds: { x: 0, y: 0, w: 160, h: 160 },
            pivot: [80, 80],
            meshCols: 6,
            meshRows: 6,
            zIndex: 1,
          },
        ],
      },
    }
  }
  window.webkit = {
    messageHandlers: {
      dock: {
        postMessage: async req => {
          switch (req.action) {
            case 'boot':
              return { ...conn, voices: [] }
            case 'connect':
              conn = {
                base: req.base,
                model: '',
                models: [
                  'GPT',
                  'GLM 4.0',
                  'Kimi Pro',
                  'Opus 4',
                  'MiniMax',
                  'ERNIE',
                  'Local / A',
                  'Llama',
                  '',
                  'Unknown_Special',
                ].filter(Boolean),
                stream: true,
                hasKey: true,
              }
              return { ...conn }
            case 'refresh':
              return { ...conn }
            case 'select':
              conn.model = req.model
              return true
            case 'save':
              library.set(req.model, req.record)
              return true
            case 'load':
              return { record: library.get(req.model), art: art.get(req.model) }
            case 'ask':
              window.messages.push(req)
              if (req.prompt === 'hold')
                return await new Promise((_, rej) => {
                  stopping = () => rej(Error('stopped'))
                })
              if (req.prompt === 'failure') throw Error('服务繁忙')
              await emit('delta', { id: req.id, text: '你好，' })
              await new Promise(r => setTimeout(r, 120))
              return '你好，我是 **SoulDock**。'
            case 'stop':
              stopping?.()
              return true
            case 'chooseArt':
              return rig()
            case 'art':
              art.set(req.model, req.art)
              return true
            case 'listen':
              setTimeout(() => emit('speech', { text: '今天的天气', final: true }), 120)
              return true
            case 'speak':
              setTimeout(() => emit('speakEnd'), 200)
              return true
            case 'capture':
              return ''
            case 'disconnect':
              conn = { base: '', models: [], model: '' }
              return true
            default:
              return true
          }
        },
      },
    },
  }
})
const act = name =>
  page
    .locator('[data-action="' + name + '"]')
    .first()
    .click()
const wait = sel => page.locator(sel).first().waitFor()
const send = async text => {
  await page.fill('#input', text)
  await page.press('#input', 'Enter')
}
async function change(name) {
  await act('models')
  await page.fill('#search', name)
  await page.locator('.tile').first().click()
  await wait('#input')
  await page.waitForFunction(
    name => document.querySelector('#current strong')?.textContent === name,
    name,
  )
}
const shot = async name =>
  page.screenshot({ path: 'artifacts/' + name + '.png', animations: 'disabled' })
try {
  await mkdir('artifacts', { recursive: true })
  await page.goto(pathToFileURL(resolve('dist/web/index.html')).href)
  await wait('#connection')
  await shot('welcome')
  await act('models')
  await wait('.tile')
  await shot('gallery')
  await page.keyboard.press('Escape')
  await page.fill('[name=base]', 'https://example.com/v1')
  await page.fill('[name=key]', 'test-only')
  await page.fill('[name=base]', 'https://other.example.com/v1')
  assert.equal(await page.inputValue('[name=key]'), '')
  await page.click('#connection [type=submit]')
  await wait('#input')
  await shot('chat-empty')
  await send('hello')
  await wait('.theirs .prose strong')
  assert.match(await page.locator('.theirs').innerText(), /SoulDock/)
  assert.ok((await page.locator('.mine .bubble').boundingBox()).height < 75)
  await act('remember')
  await act('new')
  await wait('.welcome')
  await send('remember')
  await wait('.theirs .prose strong')
  assert.match(await page.evaluate(() => window.messages.at(-1).instructions), /hello/)
  await change('Kimi Pro')
  await act('notes')
  assert.equal(await page.locator('.note-item').count(), 0)
  await act('close')
  await send('hold')
  await act('stop')
  await wait('.failed')
  await act('retry')
  assert.equal(await page.inputValue('#input'), 'hold')
  await send('failure')
  await wait('.failed')
  await act('retry')
  assert.equal(await page.inputValue('#input'), 'failure')
  await page.fill('#input', '')
  await act('listen')
  await page.waitForFunction(() => document.querySelector('#input').value === '今天的天气')
  await page.fill('#input', '')
  await act('personalize')
  await page.fill('[name=name]', '小月')
  await page.fill('[name=persona]', '沉稳的观星人。')
  await page.click('#personalize .primary')
  await wait('.title')
  await page.waitForFunction(() => document.querySelector('.title h1').textContent === '小月')
  await act('personalize')
  await act('art')
  await wait('#actor canvas')
  await act('close')
  await shot('rig')
  await change('GPT')
  assert.match(await page.locator('.mine').innerText(), /remember/)
  await change('Kimi Pro')
  await wait('#actor canvas')
  await act('personalize')
  await act('resetArt')
  await wait('#actor svg')
  await act('close')
  await act('settings')
  await page.click('[data-section=audio]')
  await shot('audio')
  await page.click('#audio .primary')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await act('call')
  await wait('[data-action=startCall]')
  await act('close')
  for (const [width, height] of [
    [810, 580],
    [1440, 920],
  ]) {
    await page.setViewportSize({ width, height })
    await shot('chat-' + width)
    assert.ok(await page.locator('.send').isVisible())
    await act('models')
    await shot('picker-' + width)
    await act('close')
  }
  await act('settings')
  await act('disconnect')
  await act('forgetKey')
  await wait('.setup-card')
  assert.deepEqual(failures, [])
  console.log(
    'PASS Chromium UI · setup, gallery, notes, profile, errors, cancellation, voice, WebGL rig and resizing',
  )
} catch (error) {
  await shot('failed')
  console.error(failures, await page.locator('#toast').textContent())
  throw error
} finally {
  await browser.close()
}
