import { $, icon, native, safeError, escape as e, button, clock } from './ui.js'
import { voiceTitle } from './voicing.js'

// Independent, cancellable feeds. Preview pixels never go to the model here.
// The caller must explicitly ask for a turn snapshot before an API request.
const feeds = new Map()
const label = { window: '屏幕共享', camera: '摄像头', mic: '麦克风', speech: '听写' }
let epoch = 0

let timer
let startTime
let transcript
let section
let currentNote
export const visualSource = () =>
  [...feeds.keys()]
    .filter(k => feeds.get(k).ready)
    .sort()
    .reverse()
    .join('+')
export const pendingSource = () => [...feeds.values()].some(v => !v.ready)
export const inRoom = () => !!section
export function updateLevel(value, output = false) {
  if (output) {
    document.documentElement.style.setProperty(
      '--mouth-level',
      Math.max(0.04, Math.min(1, value)).toFixed(2),
    )
    document.body.classList.toggle('measured', value > 0.01)
  }
  document.querySelectorAll('#speaker-wave i').forEach((b, i) => {
    const v = Math.min(
      1,
      Math.max(0.05, value * (0.48 + 0.88 * Math.abs(Math.cos(i * 2.9 + Date.now() / 130)))),
    )
    b.style.height = Math.round(3 + 20 * v) + 'px'
  })
  if (!section) return
  const bars = $('#meter')
  bars?.querySelectorAll('i').forEach((bar, i) => {
    const size = Math.min(
      1,
      Math.max(0.04, value * (0.55 + 0.7 * Math.abs(Math.sin(i * 1.79 + Date.now() / 155)))),
    )
    bar.style.setProperty('height', Math.round(3 + size * 20) + 'px')
  })
}

function toolbar(id, symbol, title, kind = '') {
  return `<button type="button" data-action="${id}" aria-label="${title}" class="call-tool ${kind}" title="${title}"><span>${icon(symbol, 21)}</span><small>${title}</small></button>`
}
export function openRoom(s) {
  if (section) return
  const host = $('main')
  const node = document.createElement('section')
  section = node

  transcript = null
  currentNote = null
  startTime = 0
  node.id = 'room'
  node.setAttribute('aria-label', '通话页面')
  node.innerHTML = `<div class="live-head">
    <button class="back-call" data-action="leave">${icon('ChevronLeft', 17)}聊天</button>
    <div class="heading"><div class="call-type">语音通话</div><span id="elapsed">准备中</span></div>
    <button data-action="liveAudio" id="voice-config" title="通话设置">${icon('Settings2', 17)}<span>通话设置</span></button>
  </div>
  <div class="call-body">
    <div id="sources">
      <div id="audio-only">
        <div class="sound-orb">${icon('AudioLines', 32)}</div>
        <h3>和${e(s.record.name || s.character.name)}通话</h3>
        <p>${e(s.conn.model)}　·　${e(voiceTitle(s))}</p>
      </div>
      ${['window', 'camera']
        .map(
          kind => `<div class="feed" data-feed="${kind}" hidden>
        <div class="placeholder">${icon('LoaderCircle', 21)}${kind === 'window' ? '等待选择共享范围' : '摄像头启动中'}</div>
        <img alt="${label[kind]}本机预览" hidden>
        <span class="source-label">${icon(kind === 'camera' ? 'Video' : 'MonitorUp', 14)}${label[kind]}</span>
        ${button(kind === 'window' ? 'shutScreen' : 'shutCamera', 'X', '关闭' + label[kind], 'feed-close', 15)}
      </div>`,
        )
        .join('')}
      <span class="local-badge" hidden>本机预览</span>
    </div>
    <div id="visual-state"></div>
    <div class="speech-state">
      <div id="meter">${'<i></i>'.repeat(9)}</div><strong id="call-phase">等待接通</strong>
      <div class="spacer"></div>
      <button id="call-interrupt" data-action="interrupt" hidden></button>
    </div>
    <div id="call-note" role="status" hidden></div>
    <div class="captions" id="captions" role="log"><div class="call-intro">可以说话或打字。开启画面后，每次提问都会附上最新一帧。仅预览时不会上传。</div></div>
    <div class="type-turn">
      <input id="typed-turn" type="text" maxlength="4000" placeholder="也可以打字提问…" aria-label="通话中打字提问">
      <button id="look" data-action="look" hidden>${icon('ScanEye', 16)}看现在</button>
      ${button('sendTurn', 'ArrowUp', '发送通话问题', 'call-send', 19)}
    </div>
  </div>
  <div class="call-tools">
    ${toolbar('liveMic', 'Mic', '麦克风')}
    ${toolbar('liveCamera', 'Video', '摄像头')}
    ${toolbar('liveScreen', 'MonitorUp', '共享屏幕')}
    ${toolbar('liveSpeaker', 'Volume2', '扬声器')}
    ${toolbar('startCall', 'Phone', '接通', 'dial-action')}
  </div>`
  host.append(node)
  document.body.classList.add('in-call')
  const input = $('#typed-turn')
  input.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault()
      $('[data-action=sendTurn]').click()
    }
  }
  input.oninput = () => refreshRoom(s)
  timer = setInterval(() => {
    if (!section || !startTime) return
    const secs = Math.floor((performance.now() - startTime) / 1000)
    $('#elapsed').textContent = [Math.floor(secs / 60), secs % 60]
      .map(v => String(v).padStart(2, '0'))
      .join(':')
  }, 500)
  refreshRoom(s)
}

export function joined(s) {
  if (!section) return
  if (!startTime) startTime = performance.now()
  $('#elapsed').textContent = '00:00'
  clearNote()
  refreshRoom(s)
}
function adjust(id, mode, text, symbol) {
  const b = $('.call-tools [data-action=' + id + ']')
  if (!b) return
  b.classList.toggle('engaged', mode)
  b.setAttribute('aria-pressed', String(mode))
  if (b.title === text) return
  b.title = text
  b.setAttribute('aria-label', text)
  b.querySelector('small').textContent = text
  b.querySelector('span').innerHTML = icon(symbol, 21)
}

export function markDelivery(status) {
  if (section) {
    const badge = $('.local-badge')
    badge.textContent = status || '本机预览'
    badge.classList.toggle('delivered', status.startsWith('已附'))
  }
}
export function refreshRoom(s) {
  if (!section) return
  const cam = feeds.has('camera'),
    screen = feeds.has('window')
  const visible = cam || screen
  const loading = pendingSource()
  $('#sources').classList.toggle('paired', cam && screen)
  $('#audio-only').hidden = visible
  $('.local-badge').hidden = !visible || loading
  $('.call-type').textContent = cam
    ? screen
      ? '视频与屏幕共享'
      : '视频通话'
    : screen
      ? '屏幕共享'
      : '语音通话'
  const msg = $('#visual-state')
  const helper = s.record.vision
  const assisted = helper ? `由 ${helper} 辅助看图 · 每轮多一次请求` : '随每次提问发送一帧'
  msg.textContent = visible
    ? loading
      ? '选择后先在本机预览'
      : `${cam && screen ? '屏幕在左，相机在右 · ' : ''}${assisted}`
    : `${s.record.recognizer === 'mlx' ? '本机语音识别' : 'Apple 听写'} · ${s.calling ? '摄像头和共享均已关闭' : '接通后自动发送语音转写'}`
  adjust('liveCamera', cam, cam ? '关闭相机' : '摄像头', cam ? 'Video' : 'VideoOff')
  adjust('liveScreen', screen, screen ? '停止共享' : '共享屏幕', screen ? 'ScreenShareOff' : 'MonitorUp')
  adjust(
    'liveMic',
    !s.muted,
    s.muted ? '打开麦克风' : s.calling ? '静音' : '麦克风',
    s.muted ? 'MicOff' : 'Mic',
  )
  adjust(
    'liveSpeaker',
    !s.outputMuted,
    s.outputMuted ? '打开声音' : '关声音',
    s.outputMuted ? 'VolumeX' : 'Volume2',
  )
  const dial = $('.dial-action')
  dial.classList.toggle('hangup', s.calling)
  dial.dataset.action = s.calling ? 'leave' : 'startCall'
  const btn = s.calling ? '挂断' : s.muted ? '开始' : '接通'
  if (dial.title !== btn) {
    dial.title = btn
    dial.setAttribute('aria-label', btn)
    dial.innerHTML = `<span>${icon(s.calling ? 'PhoneOff' : 'Phone', 22)}</span><small>${btn}</small>`
  }
  dial.disabled = !s.calling && loading
  const phase = s.transcribing
    ? '正在转写'
    : s.rendering
      ? '正在合成语音'
      : s.speaking
        ? '正在说话'
        : s.sampling
          ? '正在获取画面'
          : s.request
            ? '正在思考'
            : s.recording
              ? s.voiced
                ? '正在听你说'
                : '请说话'
              : !s.calling
                ? '等待接通'
                : s.muted
                  ? '麦克风已关闭'
                  : '已接通'
  $('#call-phase').textContent = phase
  const interrupt = $('#call-interrupt')
  interrupt.hidden = !(s.request || s.speaking || s.recording)
  interrupt.textContent = s.request
    ? '停止生成'
    : s.speaking
      ? '打断回答'
      : s.transcribing
        ? '取消转写'
        : '说完了，发送'
  const blocked = !!(s.request || loading || s.sampling || s.transcribing)
  $('#look').hidden = !visualSource()
  $('#look').disabled = blocked
  $('[data-action=sendTurn]').disabled = blocked || !$('#typed-turn').value.trim()
  if (!s.recording && !s.speaking) updateLevel(0)
  if (!visible) markDelivery('')
}

export function sayInRoom(role, text, pending = false) {
  if (!section) return
  const list = $('#captions')
  $('.call-intro')?.remove()
  if (transcript?.dataset.role !== role || !transcript?.dataset.pending) {
    transcript = document.createElement('div')
    transcript.className = 'caption'
    transcript.dataset.role = role
    const who = document.createElement('b')
    who.textContent = role === 'user' ? '我' : role === 'error' ? '提示' : '伙伴'
    transcript.append(who, document.createElement('span'))
    list.append(transcript)
  }
  transcript.querySelector('span').textContent = text
  transcript.dataset.pending = pending ? 'yes' : ''
  if (list.children.length > 60) list.firstElementChild.remove()
  list.scrollTop = list.scrollHeight
}
export function roomNote(text, source = '') {
  if (!section) return
  currentNote = source
  const el = $('#call-note')
  el.hidden = false
  el.innerHTML = `<span>${e(text)}</span>${['mic', 'camera', 'window', 'speech'].includes(source) ? `<button data-action="privacy" data-kind="${source === 'window' ? 'screen' : source}">权限设置</button>` : ''}${button('dismissNote', 'X', '关闭提示', '', 15)}`
}
export function clearNote(source = '') {
  if (section && (!source || currentNote === source)) {
    $('#call-note').hidden = true
    currentNote = null
  }
}

async function poll(kind, s, feed) {
  if (!section || feeds.get(kind) !== feed) return
  try {
    const p = await native('visualFrame', { kind, preview: true, after: feed.seq })
    if (feeds.get(kind) !== feed) return
    if (p?.image) paint(kind, p, feed)
    feed.errors = 0
  } catch (err) {
    if (feeds.get(kind) !== feed) return
    if (++feed.errors > 2) {
      await remove(kind, s)
      roomNote(safeError(err), kind)
      return
    }
  }
  if (feeds.get(kind) === feed)
    feed.timer = setTimeout(() => poll(kind, s, feed), kind === 'camera' ? 125 : 200)
}
function paint(kind, sample, feed) {
  const host = $('[data-feed="' + kind + '"]')
  if (!host || !sample.image) return
  const img = host.querySelector('img')
  img.src = 'data:image/jpeg;base64,' + sample.image
  img.hidden = false
  host.querySelector('.placeholder').hidden = true
  feed.seq = sample.seq
  feed.ready = true
}
async function remove(kind, s) {
  epoch++
  const feed = feeds.get(kind)
  if (!feed) return
  clearTimeout(feed.timer)
  feeds.delete(kind)
  const source = $('[data-feed="' + kind + '"]')
  if (source) {
    source.hidden = true
    const img = source.querySelector('img')
    img.hidden = true
    img.removeAttribute('src')
    source.querySelector('.placeholder').hidden = false
  }
  markDelivery('')
  refreshRoom(s)
  await native('endVisual', { kind })
}

export async function toggleFeed(kind, s) {
  if (!section) return
  if (feeds.has(kind)) return remove(kind, s)
  const feed = { seq: -1, ready: false, errors: 0 }
  feeds.set(kind, feed)
  epoch++
  clearNote(kind)
  markDelivery('')
  $('[data-feed="' + kind + '"]').hidden = false
  refreshRoom(s)
  try {
    const sample = await native('startVisual', { kind })
    if (feeds.get(kind) !== feed) return
    if (!sample?.image) {
      await remove(kind, s)
      roomNote('未选择画面。可重新选择，或继续语音通话。')
      return
    }
    paint(kind, sample, feed)
    refreshRoom(s)
    poll(kind, s, feed)
  } catch (err) {
    if (feeds.get(kind) !== feed) return
    await remove(kind, s)
    roomNote(safeError(err), kind)
  }
}

// Most compatible gateways take a single image. Keep an uncropped view of
// both sources, including the full chosen screen and a separate camera strip.
async function pair(screen, camera) {
  const images = await Promise.all(
    [screen, camera].map(async data => {
      const img = new Image()
      img.src = 'data:image/jpeg;base64,' + data
      await img.decode()
      return img
    }),
  )
  const canvas = document.createElement('canvas')
  canvas.width = 2080
  canvas.height = 1080
  const ctx = canvas.getContext('2d', { alpha: false })
  ctx.fillStyle = '#151924'
  ctx.fillRect(0, 0, 2080, 1080)
  function place(img, x, width, label) {
    const k = Math.min(width / img.width, 996 / img.height)
    const w = img.width * k,
      h = img.height * k
    ctx.drawImage(img, x + (width - w) / 2, 64 + (996 - h) / 2, w, h)
    ctx.font = '600 28px sans-serif'
    ctx.fillStyle = '#f8fbff'
    ctx.fillText(label, x + 15, 42)
  }
  place(images[0], 0, 1450, 'A · SCREEN')
  place(images[1], 1460, 620, 'B · CAMERA')
  return canvas.toDataURL('image/jpeg', 0.86).split(',')[1]
}

export async function turnImage() {
  const ticket = epoch
  const kinds = ['window', 'camera'].filter(k => feeds.get(k)?.ready)
  if (!kinds.length) return null
  const frames = await Promise.all(
    kinds.map(async kind => {
      const f = await native('visualFrame', { kind, preview: false })
      if (!f?.image) throw Error('画面读取失败，请重新开启该来源。')
      return f.image
    }),
  )
  const image = frames.length === 2 ? await pair(...frames) : frames[0]
  if (epoch !== ticket || !section) throw Error('画面来源已变化，本次未发送。')
  return image
}
export function delivered() {
  markDelivery(`已附画面 · ${clock(Date.now())}`)
}
export async function pauseRoom(s) {
  epoch++
  for (const feed of feeds.values()) clearTimeout(feed.timer)
  for (const kind of [...feeds.keys()]) await remove(kind, s).catch(() => {})
  startTime = 0
  if (section) {
    $('#elapsed').textContent = '已暂停'
    roomNote('窗口收起，麦克风、摄像头和共享已停止。重新开启需要的设备，再点接通。')
    refreshRoom(s)
  }
}
export async function releaseVisual() {
  epoch++

  clearInterval(timer)
  for (const feed of feeds.values()) clearTimeout(feed.timer)
  feeds.clear()
  section?.remove()
  section = null
  document.body.classList.remove('in-call')
  await native('endVisual').catch(() => {})
}
