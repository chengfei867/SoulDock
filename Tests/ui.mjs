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
              return {
                ...conn,
                voices: [],
                localSpeakers: [
                  { id: 'local/dragon', name: '白龙 · 温柔清亮', lang: 'zh-CN' },
                  { id: 'local/whale', name: '大肥鱼 · 俏皮明快', lang: 'zh-CN' },
                ],
              }
            case 'connect':
              conn = {
                base: req.base,
                model: '',
                models: [
                  'GPT',
                  'gpt-demo-2',
                  'gpt-demo-3',
                  'DeepSeek-mini',
                  'DeepSeek-max',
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
            case 'permissions':
              return { mic: 'allowed', camera: 'new', screen: 'picker', speech: 'available' }
            case 'testInput':
              setTimeout(() => emit('meterCheck', { level: 0.72, done: true, ok: true }), 120)
              return true
            case 'listen':
              if (req.call && window.rejectMic) throw Error('麦克风权限被拒绝')
              if (!req.call || !window.callListened) {
                if (req.call) window.callListened = true
                setTimeout(
                  () => emit('speech', { captureID: req.captureID, text: '今天的天气', final: true }),
                  120,
                )
              }
              return true
            case 'speak':
              setTimeout(() => emit('speakEnd'), 200)
              return true
            case 'startVisual':
            case 'visualFrame': {
              if (window.denyCamera && req.kind === 'camera') throw Error('相机权限被拒绝')
              if (window.cancelWindow && req.kind === 'window') return null
              const frame = document.createElement('canvas')
              frame.width = 720
              frame.height = 450
              const ctx = frame.getContext('2d')
              ctx.fillStyle = '#fcfcff'
              ctx.fillRect(0, 0, 720, 450)
              if (req.kind === 'window') {
                ctx.fillStyle = '#ea393f'
                ctx.beginPath()
                ctx.arc(360, 225, 132, 0, Math.PI * 2)
                ctx.fill()
              } else {
                ctx.fillStyle = '#206de8'
                ctx.fillRect(215, 90, 275, 275)
              }
              return { seq: 1, image: frame.toDataURL('image/jpeg', 0.92).split(',')[1] }
            }
            case 'endVisual':
              window.stops = (window.stops || 0) + 1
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
  await wait('#actor .art-empty')
  await act('close')
  await act('settings')
  await page.click('[data-section=audio]')
  await wait('[data-action=testInput]')
  await act('testInput')
  await page.waitForFunction(() =>
    document.querySelector('.meter-test small').innerText.includes('有输入'),
  )
  await shot('audio')
  await page.click('#audio .primary')
  await page.locator('dialog').waitFor({ state: 'hidden' })
  await act('models')
  assert.equal(await page.locator('[data-family=gpt]').count(), 1)
  assert.equal(await page.locator('[data-family=gpt] option').count(), 3)
  const selected = page.locator('[data-family=gpt] select')
  await selected.selectOption({ label: 'gpt-demo-2' })
  await page.waitForFunction(
    () => document.querySelector('#current strong').textContent === 'gpt-demo-2',
  )
  await act('models')
  await shot('families')
  await act('close')
  await page.fill('#input', '保留这条草稿')
  await act('call')
  await wait('[data-action=startCall]')
  await shot('voice')
  await act('startCall')
  await wait('.caption[data-role=assistant]')
  await page.waitForFunction(() => document.body.classList.contains('listening'))
  await act('liveMic')
  await act('liveCamera')
  await wait('[data-feed=camera] img')
  await act('liveScreen')
  await wait('[data-feed=window] img')
  await page.waitForFunction(() => !document.querySelector('#look').disabled)
  await shot('dual-preview')
  await act('look')
  await page.waitForFunction(() => document.querySelector('.delivered'))
  assert.ok(await page.evaluate(() => window.messages.at(-1).image.length > 2000))
  await shot('sent')
  await act('liveAudio')
  await wait('#audio [name=vision]')
  await shot('call-settings')
  await page.selectOption('#audio [name=vision]', { label: 'Kimi Pro' })
  await page.click('#audio .primary')
  await page.locator('#modal').waitFor({ state: 'hidden' })
  await act('liveScreen')
  await page.locator('[data-feed=window]').waitFor({ state: 'hidden' })
  await page.fill('#typed-turn', '请看镜头')
  await page.press('#typed-turn', 'Enter')
  await page.waitForFunction(() => window.messages.at(-1).prompt === '请看镜头')
  assert.equal(await page.evaluate(() => window.messages.at(-1).vision), 'Kimi Pro')
  await act('leave')
  await wait('#input')
  assert.equal(await page.inputValue('#input'), '保留这条草稿')
  await page.evaluate(() => {
    window.denyCamera = true
    window.rejectMic = true
    window.cancelWindow = true
  })
  await act('videoCall')
  await wait('#call-note')
  assert.match(await page.locator('#call-note').innerText(), /相机/)
  await act('startCall')
  await page.waitForFunction(() => document.querySelector('#call-note').innerText.includes('麦克风'))
  await page.fill('#typed-turn', '我没有麦克风')
  await act('sendTurn')
  await wait('.caption[data-role=assistant]')
  await shot('mic-denied-recover')
  await page.evaluate(() => window.receive({ type: 'suspend' }))
  await page.waitForFunction(() => document.querySelector('#elapsed')?.innerText === '已暂停')
  assert.ok(await page.locator('#room').isVisible())
  await act('leave')
  await act('shareCall')
  await wait('#call-note')
  await page.keyboard.press('Escape')
  await wait('#input')
  assert.ok(await page.evaluate(() => window.stops >= 4))
  await page.evaluate(() => {
    window.denyCamera = false
    window.rejectMic = false
    window.cancelWindow = false
  })
  for (const [width, height] of [
    [810, 580],
    [1440, 920],
  ]) {
    await page.setViewportSize({ width, height })
    await shot('chat-' + width)
    await act('shareCall')
    await wait('[data-feed=window] img')
    await act('liveCamera')
    await wait('[data-feed=camera] img')
    await shot('call-' + width)
    assert.ok(await page.locator('.dial-action').isVisible())
    await act('leave')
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
