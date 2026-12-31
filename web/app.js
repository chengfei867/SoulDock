import './app.css'
import {
  visualSource,
  turnImage,
  releaseVisual,
  pauseRoom,
  openRoom,
  refreshRoom,
  joined,
  inRoom,
  updateLevel,
  sayInRoom,
  roomNote,
  clearNote,
  toggleFeed,
  delivered,
  pendingSource,
} from './calls.js'
import { groups } from './families.js'
import { resolveVoice, voiceForm, onAudioInput, readVoice, deviceFlags, testReading } from './voicing.js'
import './live.css'
import {
  $,
  icon,
  brand,
  button,
  escape as e,
  native,
  toast,
  modal,
  dialogTitle,
  closeModal,
  safeError,
  format,
  clock,
} from './ui.js'
import { character, examples, contextFor, systemMessage, chooseModel } from './cast.js'
import { community, thumbnail, collection, loadPhotos } from './community.js'
import { sky } from './world.js'
import { mount, follow, react } from './actors.js'
import { settings, modelPicker, history, notes, connection } from './panels.js'

const newThread = () => ({ ts: Date.now(), lines: [] })
const freshRecord = () => ({
  threads: [newThread()],
  notes: [],
  name: '',
  cast: '',
  persona: '',
  voice: '',
  auto: false,
})
const s = {
  conn: { base: '', model: 'GPT', models: [] },
  record: freshRecord(),
  voices: [],
  localSpeakers: [],
  recent: Object.create(null),
  muted: false,
  outputMuted: false,
  transcribing: false,
  captureID: '',
  rendering: false,
  sampling: false,
  voiced: false,
  session: 0,
  preCallDraft: '',
  speechToken: 0,
  meta: Object.create(null),
  art: null,
  draftImage: null,
  character: character(),
  request: null,
  recording: false,
  speaking: false,
  calling: false,
  switching: false,
  composing: false,
  pet: false,
  detached: false,
}
const name = () => s.record.name || s.character.name
const lines = () => s.record.threads[0].lines
const list = () => (s.conn.base ? s.conn.models : examples)
const isActive = () => !!(s.request || s.recording || inRoom() || s.switching)
let saveQueue = Promise.resolve()
const drafts = new Map()
const draftKey = () => JSON.stringify([s.conn.base, s.conn.model])
function stashDraft() {
  if ($('#input') && s.conn.base) drafts.set(draftKey(), $('#input').value)
}
function restoreDraft() {
  const input = $('#input')
  if (input && drafts.has(draftKey())) {
    input.value = drafts.get(draftKey())
    input.oninput()
  }
}
function save() {
  const { model, base } = s.conn
  if (!base) return Promise.resolve()
  const record = JSON.stringify(s.record, (k, v) => (k === 'preview' ? undefined : v))
  saveQueue = saveQueue
    .then(() => native('save', { model, base, record }))
    .catch(err => toast('保存失败。' + safeError(err)))
  return saveQueue
}

function renderStage() {
  const c = s.character
  const families = groups(s)
  const faces = families
    .filter(g => !g.active)
    .slice(0, 4)
    .map(g => ({ id: g.selected.model, index: g.selected.index }))
  const scene = $('#stage')
  scene.style.setProperty(
    '--stage-hue',
    (['gpt', 'local'].includes(c.id)
      ? 0
      : {
          deepseek: -28,
          kimi: 14,
          claude: 120,
          glm: -57,
          grok: 38,
          minimax: 85,
          ernie: 109,
          qwen: 41,
          llama: -93,
        }[c.id] || c.hue) + 'deg',
  )
  scene.classList.toggle('static-art', community(c) && !s.art)
  scene.innerHTML = `<div class="landscape">${sky(c.seed)}</div>
    <div class="stage-nav"><div class="brand">${brand}SoulDock</div><div class="art-controls">${button('collection', 'Palette', '立绘与来源', 'glass')}${button('pet', 'Minimize2', '切换桌宠窗口', 'glass')}</div></div>
    <div class="stage-rhythm" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="stage-sparks" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<i style="--j:${i};left:${i % 2 ? 76 + (i % 4) * 4 : 9 + (i % 5) * 3}%;top:${21 + i * 4.8}%">✦</i>`).join('')}</div>
    <div class="constellation" aria-hidden="true">✧ &nbsp; ${e(c.role)} &nbsp; ✧</div>
    <button id="actor" data-action="greet" aria-label="和${e(name())}互动"></button>
    <div class="haze"></div>
    <div id="stage-reaction" aria-hidden="true"></div>
    <div id="speaker-wave" aria-hidden="true">${'<i></i>'.repeat(11)}</div>
    <div class="identity">
      <div class="title"><h1>${e(name())}</h1>${s.conn.base ? button('personalize', 'Pencil', '编辑伙伴形象和性格', 'edit', 15) : ''}</div>
      <p id="actor-note">${e(s.conn.model)}　·　${c.version}</p>
      <div class="roster"><div class="faces">${faces
        .map(({ id, index }) => {
          const x = character(id, s.meta[id]?.cast)
          return `<button title="${e(id)}" aria-label="切换到 ${e(id)}" class="face" style="background:${x.light}" data-model-index="${index}">${thumbnail(x)}</button>`
        })
        .join('')}</div>
      <button class="browse" data-action="models">${icon('LayoutGrid', 15)}${s.conn.base ? '切换伙伴' : '预览伙伴'}<span>${families.length}</span></button></div>
    </div>`
  mount($('#actor'), c, s.art).catch(() => toast('形象未能载入，请检查文件或选择社区原画。'))
}

function renderHeader() {
  if (!s.conn.base) {
    $('#top').innerHTML =
      `<span class="offline"><i class="dot"></i>本机预览</span><div class="spacer"></div>${button('models', 'LayoutGrid', '预览伙伴形象')}`
    return
  }
  $('#top').innerHTML = `<button id="current" class="model" data-action="models" title="切换模型 ⌘K">
    <i class="dot online"></i><strong>${e(s.conn.model)}</strong>${icon('ChevronDown', 15)}</button>
    <div class="spacer"></div><div class="entry-tools">
      <button data-action="call" title="语音通话" aria-label="语音通话">${icon('Phone', 16)}<span>语音</span></button>
      <button data-action="videoCall" title="视频通话" aria-label="视频通话">${icon('Video', 17)}<span>视频</span></button>
      <button data-action="shareCall" title="共享屏幕" aria-label="共享屏幕">${icon('MonitorUp', 17)}<span>共享</span></button>
    </div><i class="divider"></i>${button('notes', 'BookHeart', '长期记忆')}${button('history', 'History', '对话记录')}
    ${button('new', 'MessageSquarePlus', '新建对话 ⌘N')}<i class="divider"></i>${button('settings', 'Settings', '偏好设置 ⌘,')}`
}

function renderChat() {
  const panel = $('#conversation')
  if (!s.conn.base) {
    panel.className = 'intro'
    panel.innerHTML = `<section class="setup-card"><div class="overline">${icon('Sparkles', 16)}欢迎来到 SoulDock</div>
      <h1>你好，我是${e(name())}。</h1>
      <p>连接 OneAPI、Ollama 或兼容服务，开始聊天。</p>
      ${connection(s.conn, true)}</section>`
    return
  }
  panel.className = 'room'
  panel.innerHTML = `<div id="timeline" role="log" aria-live="polite" aria-label="聊天记录"></div>
    <div class="bottom">
      <div id="call-status"></div>
      <div class="compose">
        <div id="attachment"></div>
        <textarea id="input" aria-label="输入消息" rows="1" placeholder="和${e(name())}说点什么…" maxlength="18000"></textarea>
        <div class="tools">
          ${button('image', 'ImagePlus', '添加图片') + button('screen', 'MonitorUp', '截取屏幕区域') + button('camera', 'Camera', '拍照')}
          <i class="divider"></i>${button('toggleVoice', s.record.auto ? 'Volume2' : 'VolumeX', '自动朗读回复', s.record.auto ? 'on' : '')}
          <div class="spacer"></div>
          ${button('listen', 'Mic', '语音输入') + button('call', 'Phone', '开始语音通话', 'call-button')}
          <button class="send" data-action="send" title="发送 (Enter)" aria-label="发送消息">${icon('ArrowUp', 21)}</button>
        </div>
      </div>
      <div class="hint">${icon('LockKeyhole', 12)} 本机加密保存　·　Enter 发送，Shift + Enter 换行</div>
    </div>`
  renderMessages()
  const input = $('#input')
  input.oninput = () => {
    input.style.height = 'auto'
    input.style.height = Math.min(input.scrollHeight, 147) + 'px'
    controls()
  }
  input.oncompositionstart = () => {
    s.composing = true
  }
  input.oncompositionend = () => {
    s.composing = false
  }
  input.onkeydown = event => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.isComposing &&
      !s.composing &&
      event.keyCode !== 229
    ) {
      event.preventDefault()
      if (!s.request && !s.recording) run(send)
    }
  }
  input.onpaste = async event => {
    const file = [...event.clipboardData.files].find(f => /^image\/(png|jpeg|webp)$/.test(f.type))
    if (!file) return
    event.preventDefault()
    await run(() => pasteImage(file))
  }
  controls()
  input.focus()
}

const starters = [
  ['MessageCircle', '随便聊聊', '我们来聊聊天吧，先给我出一个有趣的小问题。'],
  ['Orbit', '找点灵感', '帮我想三个有趣又能在周末完成的小项目。'],
  ['AudioLines', '语音通话', ''],
]

function row(msg, index) {
  const mine = msg.role === 'user'
  const badge = mine
    ? ''
    : `<div class="mini" style="background:${s.character.light}">${thumbnail(s.character)}</div>`
  return `<article data-line="${index}" class="msg ${mine ? 'mine' : 'theirs'}">
    ${badge}<div class="msg-body">
      <div class="msg-label">${e(mine ? '我' : name())}<time>${clock(msg.ts)}</time></div>
      <div class="bubble ${msg.failed ? 'failed' : ''}">${msg.picture ? imageMarker(msg) : ''}
        <div class="prose">${msg.pending && !msg.text ? '<span class="typing"><i></i><i></i><i></i></span>' : mine ? e(msg.text) : format(msg.text)}</div>
      </div>
      <div class="msg-tools">${
        !msg.pending && !msg.failed
          ? button('copy', 'Copy', '复制内容', '', 14) +
            button('remember', 'BookmarkPlus', '保存到长期记忆', '', 14) +
            (mine ? '' : button('speak', 'Play', '朗读', '', 14))
          : msg.failed && index === lines().length - 1
            ? '<button class="link" data-action="retry">重新编辑</button>'
            : ''
      }</div>
    </div></article>`
}
function imageMarker(msg) {
  return msg.preview
    ? `<img class="sent-img" src="data:image/jpeg;base64,${msg.preview}" alt="已发送的图片">`
    : `<span class="marker">${icon('ImagePlus', 15)} 图片未留存</span>`
}
function renderMessages() {
  const timeline = $('#timeline')
  if (!timeline) return
  timeline.innerHTML = lines().length
    ? `<div class="stream">${lines().map(row).join('')}</div>`
    : `<div class="welcome">
        <div class="welcome-face" style="background:${s.character.light}">${thumbnail(s.character)}${icon('Sparkles', 23)}</div>
        <h2>嗨，我是${e(name())}。</h2>
        <p>今天想一起做点什么？</p>
        <div class="starters">${starters.map(([symbol, label], i) => `<button data-action="starter" data-index="${i}">${icon(symbol, 16)}${label}</button>`).join('')}</div>
      </div>`
  timeline.scrollTop = timeline.scrollHeight
}

function controls() {
  document.body.classList.toggle('speaking', s.speaking)
  document.body.classList.toggle('listening', s.recording && !s.transcribing)
  document.body.classList.toggle('rendering', s.rendering)
  refreshRoom(s)
  document.body.classList.toggle('ponder', !!s.request)
  if (!$('#input')) return
  const input = $('#input'),
    send = $('.send')
  send.innerHTML = icon(s.request ? 'Square' : 'ArrowUp', s.request ? 16 : 21)
  send.dataset.action = s.request ? 'stop' : 'send'
  send.setAttribute('aria-label', s.request ? '停止生成' : '发送消息')
  send.disabled = !s.request && (s.recording || (!input.value.trim() && !s.draftImage))
  input.readOnly = s.recording
  const mic = $('[data-action=listen]')
  mic.classList.toggle('recording', s.recording)
  mic.innerHTML = icon(s.recording ? 'MicOff' : 'Mic')
  const phone = $('.call-button')
  phone.classList.toggle('hangup', s.calling)
  phone.title = s.calling ? '结束语音通话' : '开始语音通话'
  phone.setAttribute('aria-label', phone.title)
  phone.innerHTML = icon(s.calling ? 'PhoneOff' : 'Phone')
  const sound = $('[data-action=toggleVoice]')
  sound.classList.toggle('on', s.record.auto)
  sound.innerHTML = icon(s.record.auto ? 'Volume2' : 'VolumeX')
  const visual = visualSource()
  const label = s.transcribing
    ? '正在转写'
    : s.rendering
      ? '正在合成语音'
      : s.recording
        ? '正在听，点麦克风结束'
        : s.speaking
          ? '正在朗读'
          : s.request
            ? '正在思考'
            : s.calling
              ? '通话中'
              : ''
  $('#call-status').innerHTML = label
    ? `<div class="indicator">${icon('AudioLines', 16)}${visual ? (visual === 'window' ? '共享窗口 · ' : '相机开启 · ') : ''}${label}
      ${s.speaking ? '<button data-action="quiet">停止朗读</button>' : ''}${s.recording && !s.calling ? '<button data-action="cancelMic">取消</button>' : ''}
      ${s.calling ? '<button class="danger" data-action="call">挂断</button>' : ''}</div>`
    : ''
}

async function run(fn) {
  try {
    return await fn()
  } catch (error) {
    if (inRoom()) {
      roomNote(safeError(error))
      if (s.calling && !s.recording && !s.request && !s.speaking) s.muted = true
      controls()
    } else toast(safeError(error))
  }
}
function attachment(value) {
  s.draftImage = value
  $('#attachment').innerHTML = value
    ? `<div class="thumb"><img src="data:image/jpeg;base64,${value}" alt="待发送图片">${button('removeImage', 'X', '移除附件', '', 14)}<span>${s.record.vision ? '看图助手 · ' + e(s.record.vision) + '（多一次请求）' : '仅发送本次预览'}</span></div>`
    : ''
  controls()
}
async function pasteImage(file) {
  if (file.size > 20_000_000) throw new Error('请选择小于 20 MB 的图片。')
  const token = s.record
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height))
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  if (token === s.record) attachment(canvas.toDataURL('image/jpeg', 0.84).split(',')[1])
}

async function change(model, select = true, keepDraft = true) {
  if (isActive()) throw new Error('请先结束当前通话或生成。')
  s.switching = true
  try {
    await saveQueue
    if (s.speaking) await quiet()
    if (select && keepDraft) stashDraft()
    const record = s.conn.base ? await native('load', { model }) : {}
    if (select && s.conn.base) await native('select', { model })
    s.conn.model = model
    s.recent[character(model).id] = model
    s.record = {
      ...freshRecord(),
      recognizer: s.localVoice ? 'mlx' : 'system',
      ...(record.record ? JSON.parse(record.record) : {}),
    }
    s.meta[model] = { name: s.record.name, cast: s.record.cast }
    s.character = character(model, s.record.cast)
    s.art = record.art || null
    s.draftImage = null
    s.composing = false
    if (s.pet) {
      renderPet()
      return
    }
    closeModal()
    renderStage()
    renderHeader()
    renderChat()
    restoreDraft()
    if (s.detached) await native('sync')
  } finally {
    s.switching = false
  }
}

function append(piece) {
  const msg = lines().at(-1)
  if (!msg?.pending) return
  msg.text += piece
  const timeline = $('#timeline')
  const sticky = timeline.scrollHeight - timeline.scrollTop - timeline.clientHeight < 110
  const block = $('.msg:last-child .prose')
  if (block) block.textContent = msg.text
  if (inRoom()) sayInRoom('assistant', msg.text, true)
  if (sticky) timeline.scrollTop = timeline.scrollHeight
}

async function send(override) {
  if (s.switching || s.request || s.recording) return
  if (s.conn.needsKey) {
    settings(s)
    return toast('请重新填写本次使用的密钥。')
  }
  const input = $('#input')
  if (!input) return
  const live = inRoom()
  const callTicket = s.session
  if (s.sampling) return
  if (live && pendingSource()) {
    if (typeof override === 'string') {
      $('#typed-turn').value = override
      s.muted = true
      roomNote('画面正在切换，文字已留在输入框。确认预览后再发送。')
      controls()
    }
    return
  }
  if (s.speaking) await quiet()
  const sources = live ? visualSource() : ''
  let picture = s.draftImage
  if (live) {
    s.sampling = !!sources
    controls()
    try {
      picture = sources ? await turnImage() : null
    } finally {
      s.sampling = false
      controls()
    }
  }
  if (live && (!inRoom() || s.session !== callTicket)) return
  const text =
    (typeof override === 'string' ? override : input.value).trim() ||
    (picture ? '帮我看看这张图片。' : '')
  if (!text || s.switching || s.request || s.recording) return
  if (live) {
    sayInRoom('user', text)
    clearNote()
  }
  const id = crypto.randomUUID()
  const past = contextFor(lines())
  const msg = { role: 'assistant', text: '', ts: Date.now(), pending: true }
  s.request = id
  s.record.threads[0].ts = Date.now()
  lines().push({ role: 'user', text, ts: Date.now(), picture: !!picture, preview: picture }, msg)
  input.value = ''
  drafts.delete(draftKey())
  input.style.height = 'auto'
  attachment(null)
  renderMessages()
  let answer
  try {
    answer = await native('ask', {
      id,
      model: s.conn.model,
      mode: s.record.protocol || '',
      vision: picture ? s.record.vision || '' : '',
      prompt: text,
      image: picture || '',
      instructions:
        systemMessage(s.conn.model, s.record, s.character) +
        (live
          ? '\n现在是分轮通话。回答自然、简短，默认只说一到三句话。只根据实际收到的图片或辅助描述回答画面问题。' +
            (sources === 'window+camera'
              ? '附图左侧 A 是共享屏幕，右侧 B 是摄像头。'
              : sources === 'window'
                ? '当前附图是共享屏幕。'
                : sources === 'camera'
                  ? '当前附图来自摄像头。'
                  : '本轮没有画面。')
          : ''),
      history: past,
    })
    if (s.request !== id) return
    msg.text = answer
    if (live) {
      sayInRoom('assistant', answer)
      if (picture && sources === visualSource()) delivered()
    }
  } catch (error) {
    if (s.request !== id) return
    msg.failed = true
    msg.text = safeError(error)
    if (live) {
      s.muted = true
      roomNote(msg.text + (picture ? ' 可在通话设置选择看图助手。' : ''))
      sayInRoom('error', msg.text)
    }
  } finally {
    if (s.request === id) {
      s.request = null
      delete msg.pending
      // Keep attachments only until the next turn. They never go into storage.
      for (const old of lines().slice(0, -2)) delete old.preview
      renderMessages()
      controls()
      await save()
    }
  }
  if (answer && lines().at(-1) === msg) {
    if (/[好喜乐笑太棒😊！!]/u.test(answer)) react()
    if (s.detached) await native('petLine', { text: Array.from(answer).slice(0, 90).join('') })
    if (live && callTicket !== s.session) return
    if ((live && s.calling && !s.outputMuted) || (!live && s.record.auto)) await speak(answer)
    else if (live) await resumeMic()
  }
}

async function stop() {
  const id = s.request
  if (!id) return
  const current = lines().at(-1)
  s.request = null
  if (current?.pending) {
    delete current.pending
    if (!current.text) {
      current.text = '已停止生成。'
      current.failed = true
    }
  }
  renderMessages()
  controls()
  await native('stop', { id })
  await save()
}
async function speak(value, options = s.record, sample = false) {
  const root = document.createElement('div')
  root.innerHTML = format(value)
  root.querySelectorAll('pre').forEach(block => block.remove())
  const text = root.textContent.trim().slice(0, 3500)
  if (!text) {
    await resumeMic()
    return
  }
  const selected = resolveVoice(s, options)
  s.speechToken++
  s.speaking = true
  s.sample = sample
  s.rendering = selected.voice.startsWith('local/')
  updateLevel(0, true)
  controls()
  try {
    await native('speak', { text, ...selected, token: s.speechToken })
  } catch (error) {
    s.speaking = false
    s.rendering = false
    controls()
    throw error
  }
}
async function quiet() {
  s.speechToken++
  s.speaking = false
  s.rendering = false
  updateLevel(0, true)
  controls()
  await native('silence')
}

let draftPrefix = ''
let rearm
async function resumeMic(delay = 230) {
  clearTimeout(rearm)
  const token = s.session
  if (!s.calling || s.muted) return
  rearm = setTimeout(() => {
    if (
      token === s.session &&
      s.calling &&
      inRoom() &&
      !s.muted &&
      !s.recording &&
      !s.speaking &&
      !s.request &&
      !s.sampling &&
      !$('#modal').open
    )
      run(listen)
  }, delay)
}

async function listen() {
  if (s.request || s.switching || s.transcribing || s.sampling || (s.calling && s.speaking)) return
  if (s.recording) {
    await native('finishMic')
    return
  }
  if (s.speaking) await quiet()
  const captureID = crypto.randomUUID()
  s.captureID = captureID
  draftPrefix = inRoom() ? '' : $('#input').value
  s.recording = true
  s.voiced = false
  s.transcribing = false
  controls()
  try {
    await native('listen', {
      recognizer: s.record.recognizer || 'system',
      call: s.calling,
      gap: s.record.gap || 1.1,
      captureID,
    })
  } catch (err) {
    if (captureID !== s.captureID) return
    s.recording = false
    if (inRoom()) {
      s.muted = true
      roomNote(
        safeError(err) + ' 仍可打字或点「看现在」。',
        /听写/.test(safeError(err)) ? 'speech' : 'mic',
      )
    } else toast(safeError(err))
    controls()
  }
}
async function cancelMic() {
  clearTimeout(rearm)
  s.captureID = ''
  s.transcribing = false
  if (!s.recording) return
  s.recording = false
  if (!inRoom()) $('#input').value = draftPrefix
  controls()
  await native('cancelMic')
}
async function openCall(kind = '') {
  if (inRoom()) return
  if (s.conn.needsKey) {
    settings(s)
    return toast('请先填写密钥。')
  }
  if (s.request || s.switching) return toast('请先停止正在生成的回复。')
  if (s.speaking) await quiet()
  if (s.recording) await cancelMic()
  s.preCallDraft = $('#input').value
  s.preCallImage = s.draftImage
  s.session++
  s.muted = false
  s.outputMuted = false

  s.calling = false
  openRoom(s)
  renderStage()
  if (kind) await toggleFeed(kind, s)
}
async function endCall() {
  if (!inRoom()) return
  s.session++
  s.calling = false
  s.muted = true
  s.sampling = false
  clearTimeout(rearm)
  if ($('#modal').open) closeModal()
  await Promise.all([cancelMic(), quiet(), stop(), releaseVisual()])
  renderStage()
  renderMessages()
  $('#input').value = s.preCallDraft || ''
  attachment(s.preCallImage || null)
  s.preCallImage = null
  $('#input').oninput()
  $('#input').focus()
}
async function manualTurn(look = false) {
  if (!inRoom() || s.request || s.sampling || pendingSource()) return
  const typed = $('#typed-turn')
  const question = typed.value.trim() || (look ? '请告诉我你在本轮画面里看到了什么。' : '')
  if (!question) return
  if (!s.calling) {
    s.calling = true
    s.muted = true
    joined(s)
  }
  await cancelMic()
  if (s.speaking) await quiet()
  if (!inRoom()) return
  typed.value = ''
  try {
    await send(question)
  } catch (err) {
    if (inRoom() && !typed.value) typed.value = question
    throw err
  }
}

async function submitConnection(form) {
  if (isActive()) return toast('请先停止当前任务。')
  const f = new FormData(form)
  const args = {
    base: f.get('base').trim(),
    key: f.get('key').trim(),
    manual: f.get('manual').trim(),
    mode: f.get('mode'),
    stream: f.has('stream'),
    remember: f.has('remember'),
    reuse: form.dataset.cleared !== '1',
  }
  const error = form.querySelector('.error')
  error.textContent = ''
  const submit = form.querySelector('[type=submit]')
  const label = submit.innerHTML
  submit.innerHTML = icon('LoaderCircle') + '连接中'
  submit.disabled = true
  try {
    await saveQueue
    stashDraft()
    const profile = await native('connect', args)
    form.elements.key.value = ''
    if (profile.base !== s.conn.base) {
      s.meta = Object.create(null)
      s.recent = Object.create(null)
    }
    s.conn = profile
    await change(chooseModel(profile.models, profile.model), true, false)
    toast(args.manual ? '已应用手动模型，请发送消息验证。' : `已获取 ${profile.models.length} 个模型`)
  } catch (err) {
    error.textContent = safeError(err)
  } finally {
    submit.disabled = false
    submit.innerHTML = label
  }
}

async function refresh() {
  const b = $('[data-action=refresh]')
  if (b) {
    b.disabled = true
    b.innerHTML = icon('LoaderCircle')
  }
  try {
    const latest = await native('refresh')
    s.conn.models = latest.models
    modelPicker(s)
    renderStage()
    toast('模型清单已更新。')
  } finally {
    if (b) {
      b.disabled = false
      b.innerHTML = icon('RefreshCw')
    }
  }
}

function addNote(value) {
  const note = value.trim()
  if (!note) return
  if (s.record.notes.length >= 30) throw Error('记忆已满，请先移除一些。')
  if (s.record.notes.includes(note)) throw Error('已在记忆中。')
  if (note.length > 360) {
    notes(s)
    $('#note textarea').value = note.slice(0, 360)
    return toast('请确认要保留的 360 字。')
  }
  s.record.notes.unshift(note)
  save()
  if ($('#modal').open) notes(s)
  toast('已加入这位伙伴的长期记忆。')
}

const actions = {
  models: () => modelPicker(s),
  close: () => closeModal(),
  settings: () => settings(s),
  personalize: () => settings(s, 'character'),
  audio: () => settings(s, 'audio'),
  refresh,
  send,
  stop,
  listen,
  quiet,
  cancelMic,
  history: () => history(s),
  notes: () => notes(s),
  greet: () => (community(s.character) && !s.art ? actions.collection() : react()),
  collection: () => collection(s),
  credits: () => native('credits'),
  community: () => switchArt('download'),
  reveal(el) {
    const input = el.closest('label').querySelector('input')
    input.type = input.type === 'password' ? 'text' : 'password'
    el.innerHTML = icon(input.type === 'password' ? 'Eye' : 'EyeOff')
  },
  disconnect() {
    modal(
      dialogTitle('断开当前服务') +
        '<div class="form-body"><p>将移除保存的接入密钥。加密对话留在本机，重新连接同一地址后仍可打开。</p><div class="form-footer"><button class="soft" data-action="settings">取消</button><button class="primary caution" data-action="forgetKey">确认断开</button></div></div>',
    )
  },
  async forgetKey() {
    await saveQueue
    await native('disconnect')
    drafts.clear()
    s.conn = { base: '', models: [], model: 'GPT' }
    s.detached = false
    s.meta = Object.create(null)
    s.recent = Object.create(null)
    await change('GPT', false)
  },
  async new() {
    drafts.delete(draftKey())
    s.draftImage = null
    if (lines().length) {
      s.record.threads.unshift(newThread())
      await save()
    }
    closeModal()
    renderChat()
  },
  async testInput(el) {
    if (s.speaking) await quiet()
    if (s.testing) {
      await native('cancelMic')
      s.testing = false
      el.textContent = '测试麦克风'
      testReading({ level: 0, done: true, error: '已停止设备测试。' })
      return
    }
    s.testing = true
    el.textContent = '停止测试'
    const panel = $('#audio .meter-test')
    panel.hidden = false
    panel.querySelector('small').textContent = '请说句话。测试约 4 秒，不保存、不上传。'
    try {
      await native('testInput')
    } catch (error) {
      s.testing = false
      el.textContent = '测试麦克风'
      testReading({ level: 0, done: true, error: safeError(error) })
    }
  },
  async sample(el) {
    if (s.testing) await actions.testInput($('[data-action=testInput]'))
    const settings = readVoice(el.closest('form'))
    if (s.speaking) await quiet()
    else await speak(`你好，我是${name()}。今天想和我聊点什么？`, settings, true)
  },
  async art() {
    const artwork = await native('chooseArt')
    if (!artwork) return
    await mount($('#actor'), s.character, artwork)
    await native('art', { model: s.conn.model, art: artwork })
    s.art = artwork
    if (s.detached) await native('sync')
    settings(s, 'character')
  },
  async resetArt() {
    await native('art', { model: s.conn.model })
    s.art = null
    renderStage()
    if (s.detached) await native('sync')
    settings(s, 'character')
  },
  call: () => openCall(),
  videoCall: () => openCall('camera'),
  shareCall: () => openCall('window'),
  liveCamera: () => toggleFeed('camera', s),
  liveScreen: () => toggleFeed('window', s),
  shutScreen: () => toggleFeed('window', s),
  shutCamera: () => toggleFeed('camera', s),
  sendTurn: () => manualTurn(),
  look: () => manualTurn(true),
  dismissNote: () => clearNote(),
  privacy: el => native('privacy', { kind: el.dataset.kind }),
  voiceCredits: () => native('voiceCredits'),
  leave: endCall,
  async startCall() {
    if (!inRoom() || s.calling || pendingSource()) return
    s.calling = true
    joined(s)
    if (!s.muted) await listen()
    controls()
  },
  async liveMic() {
    s.muted = !s.muted
    if (s.muted) await cancelMic()
    else {
      clearNote()
      if (s.calling && !s.recording && !s.request && !s.speaking) await listen()
    }
    controls()
  },
  async liveSpeaker() {
    s.outputMuted = !s.outputMuted
    if (s.outputMuted && s.speaking) {
      await quiet()
      await resumeMic()
    }
    controls()
  },
  async interrupt() {
    if (s.transcribing) {
      await cancelMic()
      await resumeMic()
    } else if (s.recording) await native('finishMic')
    else if (s.speaking) {
      await quiet()
      await resumeMic()
    } else if (s.request) {
      await stop()
      sayInRoom('error', '已停止生成。')
      await resumeMic()
    }
  },
  async liveAudio() {
    if (s.recording) await cancelMic()
    if (s.speaking) await quiet()
    modal(
      `${dialogTitle('通话设置', s.conn.model)}<div class="form-body">${voiceForm(s, true)}</div>`,
      'preferences',
    )
    deviceFlags()
    $('#modal').addEventListener(
      'close',
      () => {
        if (s.sample && s.speaking) run(quiet)
        if (inRoom()) resumeMic(350)
      },
      { once: true },
    )
  },
  async resetTone() {
    const form = $('#audio')
    if (!form) return
    const opt = resolveVoice(s, {})
    form.elements.voice.value = 'auto'
    form.elements.style.value = opt.style
    form.elements.rate.value = opt.rate
    form.elements.pitch.value = opt.pitch
    for (const field of ['rate', 'pitch', 'voice']) onAudioInput(s, form.elements[field])
  },
  async toggleVoice() {
    if (s.calling) return toast('通话中自动朗读。')
    if (s.speaking) await quiet()
    s.record.auto = !s.record.auto
    controls()
    await save()
    toast(s.record.auto ? '已开启自动朗读' : '已关闭自动朗读')
  },
  async starter(el) {
    const prompt = starters[Number(el.dataset.index)][2]
    if (!prompt) return actions.call()
    $('#input').value = prompt
    $('#input').oninput()
    $('#input').focus()
  },
  async image() {
    return attach('image')
  },
  async screen() {
    return attach('screen')
  },
  async camera() {
    return attach('camera')
  },
  removeImage() {
    attachment(null)
  },
  async copy(_, msg) {
    await native('copy', { text: msg.text })
    toast('已复制')
  },
  remember(_, msg) {
    addNote(msg.text)
  },
  async speak(_, msg) {
    if (s.speaking) return quiet()
    await speak(msg.text)
  },
  retry() {
    const input = $('#input')
    input.value = lines().at(-2)?.text || ''
    if (lines().at(-2)?.preview) attachment(lines().at(-2).preview)
    lines().splice(-2)
    renderMessages()
    input.oninput()
    input.focus()
    save()
  },
  async pet() {
    if (!s.conn.base) return toast('请先连接服务，再打开独立桌宠。')
    await saveQueue
    s.detached = await native('pet')
    toast(s.detached ? '桌宠已置顶，拖动可移动位置。' : '桌宠已收起。')
  },
  activate: () => native('activate'),
  hidePet: () => native('hidePet'),
}

async function attach(kind) {
  if (isActive()) return toast('请先结束正在进行的操作。')
  const record = s.record
  const image = await native('capture', { kind })
  if (image && record === s.record) {
    attachment(image)
    $('#input').focus()
  }
}

function renderPet() {
  const root = $('#root')
  root.innerHTML = `<aside id="pet">
    <div id="pet-line"></div><button id="actor" aria-label="返回 SoulDock 主窗口" data-action="activate"></button>
    <div id="speaker-wave" aria-hidden="true">${'<i></i>'.repeat(11)}</div>
    <div class="pet-toolbar">${button('activate', 'PanelTopOpen', '打开聊天', 'glass', 15)}<span>${e(name())}</span>${button('hidePet', 'X', '收起桌宠', 'glass', 15)}</div>
  </aside>`
  let point,
    moved = false
  const actor = $('#actor')
  actor.onpointerdown = event => {
    point = [event.screenX, event.screenY]
    moved = false
  }
  actor.onpointermove = event => {
    if (event.buttons !== 1 || !point || moved) return
    if (Math.abs(event.screenX - point[0]) + Math.abs(event.screenY - point[1]) > 4) {
      moved = true
      native('drag')
    }
  }
  actor.onclick = ev => {
    if (moved) {
      ev.stopPropagation()
      moved = false
    }
  }
  mount(actor, s.character, s.art).catch(() => {})
}

document.addEventListener('click', event =>
  run(async () => {
    const b = event.target.closest('button')
    if (!b || b.disabled) return
    const { action, section, modelIndex, thread, remove, forget } = b.dataset
    if (
      isActive() &&
      (section ||
        modelIndex !== undefined ||
        [
          'settings',
          'history',
          'new',
          'personalize',
          'refresh',
          'disconnect',
          'models',
          'collection',
        ].includes(action))
    ) {
      return toast('请先结束当前生成或通话。')
    }
    if (section) {
      if (s.testing) {
        s.testing = false
        await native('cancelMic')
      }
      if (s.sample && s.speaking) await quiet()
      settings(s, section)
      if (section === 'audio') await deviceFlags()
      return
    }
    if (modelIndex !== undefined) return change(list()[Number(modelIndex)])
    if (thread !== undefined || remove !== undefined) {
      const threads = s.record.threads
      if (remove !== undefined) {
        if (!b.classList.contains('confirm')) {
          b.classList.add('confirm')
          b.innerHTML = '确认删除'
          return
        }
        threads.splice(Number(remove), 1)
        if (!threads.length) threads.push(newThread())
      } else {
        const selected = threads.splice(Number(thread), 1)[0]
        threads.unshift(selected)
        closeModal()
      }
      s.draftImage = null
      await save()
      renderChat()
      if (remove !== undefined) history(s)
      return
    }
    if (forget !== undefined) {
      s.record.notes.splice(Number(forget), 1)
      await save()
      notes(s)
      return
    }
    const index = b.closest('[data-line]')?.dataset.line
    if (s.calling && ['quiet', 'speak'].includes(action)) {
      if (s.speaking) {
        await quiet()
        await listen()
      }
      return
    }
    if (action && Object.hasOwn(actions, action)) await actions[action](b, lines()[index])
  }),
)
document.addEventListener('submit', ev => {
  ev.preventDefault()
  const form = ev.target
  run(async () => {
    const f = new FormData(form)
    if (form.id === 'connection') return submitConnection(form)
    if (form.id === 'note') return addNote(f.get('note'))
    if (form.id === 'personalize') {
      for (const field of ['name', 'cast', 'persona', 'protocol', 'vision'])
        s.record[field] = f.get(field).trim()
    } else if (form.id === 'audio') {
      Object.assign(s.record, readVoice(form))
      if (s.speaking && s.sample) await quiet()
      if (inRoom()) {
        s.record.vision = f.get('vision') || ''
        await save()
        closeModal()
        refreshRoom(s)
        clearNote()
        toast('通话设置已更新。')
        return
      }
    } else return
    await save()
    stashDraft()
    await change(s.conn.model, false)
    toast('设置已保存')
  })
})
document.addEventListener('input', ev => {
  const el = ev.target
  onAudioInput(s, el)
  if (el.name === 'base') {
    const form = el.closest('form')
    if (form) {
      form.elements.key.value = ''
      form.elements.key.placeholder = '输入当前服务的密钥'
      form.dataset.cleared = '1'
    }
  }
})
document.addEventListener('change', ev => {
  if (ev.target.matches('select.variant')) run(() => change(list()[Number(ev.target.value)]))
})
$('#modal').addEventListener('close', () => {
  if (s.testing) {
    s.testing = false
    native('cancelMic').catch(() => {})
  }
  if (s.speaking && s.sample) run(quiet)
})
window.addEventListener('focus', () => deviceFlags())
document.addEventListener('pointermove', follow)
document.addEventListener('mousedown', evt => {
  if (
    evt.button === 0 &&
    !evt.target.closest('button,input,textarea,select') &&
    evt.target.closest('#top,.stage-nav,.live-head')
  ) {
    native('drag')
  }
})
document.addEventListener('keydown', ev => {
  if (s.pet || $('#modal').open) return
  if (ev.key === 'Escape') {
    if (inRoom()) run(endCall)
    else if (s.request) run(stop)
    else if (s.recording) run(cancelMic)
    else if (s.speaking) run(quiet)
  }
  if (!ev.metaKey || isActive()) return
  const action = { ',': 'settings', k: 'models', n: 'new' }[ev.key]
  if (action && (s.conn.base || action === 'models')) {
    ev.preventDefault()
    run(actions[action])
  }
})
$('#modal').addEventListener('click', ev => {
  if (ev.target === $('#modal')) {
    const { left, right, top, bottom } = $('#modal').getBoundingClientRect()
    if (ev.clientX < left || ev.clientX > right || ev.clientY < top || ev.clientY > bottom) closeModal()
  }
})
$('#modal').addEventListener('cancel', ev => {
  ev.preventDefault()
  closeModal()
})

let petTimer
window.receive = ev =>
  run(async () => {
    if (ev.type === 'suspend') {
      s.speaking = false
      if ($('#modal').open && inRoom()) closeModal()
      if (inRoom()) {
        s.session++
        s.calling = false
        s.sampling = false
        s.muted = false
        s.rendering = false
        clearTimeout(rearm)
        await Promise.all([stop(), cancelMic(), pauseRoom(s)])
      } else if (s.recording) await cancelMic()
      s.rendering = false
      controls()
      return
    }
    if (ev.type === 'delta' && ev.id === s.request) append(ev.text)
    if (ev.type === 'meterCheck' && s.testing) {
      testReading(ev)
      if (ev.done) {
        s.testing = false
        const target = $('[data-action=testInput]')
        if (target) target.textContent = '测试麦克风'
      }
    }
    if (ev.type === 'inputLevel' && ev.captureID === s.captureID) {
      s.voiced = !!ev.voiced
      updateLevel(ev.level)
      if (inRoom()) refreshRoom(s)
    }
    if (ev.type === 'transcribing' && ev.captureID === s.captureID) {
      s.transcribing = true
      controls()
    }
    if (ev.speechToken != null && ev.speechToken !== s.speechToken && !s.pet) return
    if (ev.type === 'rendering') {
      s.rendering = !!ev.value
      controls()
    }
    if (ev.type === 'outputLevel') updateLevel(ev.level, true)
    if (ev.type === 'speakEnd') {
      if (!s.speaking) return
      const demo = s.sample
      s.speaking = false
      s.sample = false
      s.rendering = false
      updateLevel(0, true)
      controls()
      if (ev.error) {
        if (inRoom()) {
          roomNote(ev.error)
          s.outputMuted = true
          controls()
        } else toast(ev.error)
      }
      if (!demo) await resumeMic()
    }
    if (ev.type === 'speech' && s.recording && (!ev.captureID || ev.captureID === s.captureID)) {
      if (!inRoom()) {
        $('#input').value = draftPrefix + (ev.text || '')
        $('#input').oninput()
      } else if (!ev.final && ev.text) sayInRoom('user', ev.text, true)
      if (ev.final) {
        s.recording = false
        s.captureID = ''
        s.transcribing = false
        s.voiced = false
        controls()
        if (ev.error || !ev.text?.trim()) {
          if (!inRoom()) toast(ev.error || '没有听清，请再试一次。')
          else if (ev.error) {
            s.muted = true
            roomNote(ev.error, 'mic')
            controls()
          } else {
            roomNote('没有听清，仍在通话中。请再说一次，或直接打字。')
            await resumeMic(650)
          }
        } else if (s.calling) {
          if (!s.muted) await send(ev.text)
        } else $('#input').focus()
      }
    }
    if ((ev.type === 'sync' && s.pet) || ev.type === 'refreshPack') await boot()
    if (ev.type === 'detached') s.detached = ev.value
    if (ev.type === 'petSpeaking') document.body.classList.toggle('speaking', ev.value)
    if (ev.type === 'line' && s.pet) {
      clearTimeout(petTimer)
      const bubble = $('#pet-line')
      bubble.textContent = ev.text
      petTimer = setTimeout(() => {
        bubble.textContent = ''
      }, 9000)
    }
    if (
      ev.type === 'shortcut' &&
      !isActive() &&
      !s.pet &&
      !$('#modal').open &&
      s.conn.base &&
      ['settings', 'models', 'new', 'pet'].includes(ev.action)
    ) {
      return actions[ev.action]()
    }
  })
async function switchArt(option) {
  const buttons = [...document.querySelectorAll('.collection-dialog button')]
  for (const b of buttons) b.disabled = true
  const primary = $('.collection-dialog .primary')
  if (primary) primary.textContent = '正在载入…'
  try {
    const { installed, photos } = await native('portraits', { option })
    loadPhotos(photos)
    s.installed = installed
    closeModal()
    renderStage()
    if (s.conn.base && !inRoom()) renderMessages()
    if (s.detached) await native('sync')
    toast('已载入社区原画。')
  } catch (err) {
    if ($('.collection-dialog .error')) $('.collection-dialog .error').textContent = safeError(err)
    if (primary) primary.textContent = '重试'
    for (const b of buttons) b.disabled = false
  }
}
async function boot() {
  const { voices, localSpeakers, pet, detached, installed, photos, localVoice, ...conn } =
    await native('boot')
  s.localVoice = !!localVoice
  loadPhotos(photos)
  s.installed = !!installed
  s.conn = conn
  s.voices = voices || []
  s.localSpeakers = localSpeakers || []
  s.pet = !!pet
  s.detached = !!detached
  document.body.classList.toggle('pet', s.pet)
  if (!s.pet)
    $('#root').innerHTML =
      '<aside id="stage"></aside><main><header id="top"></header><section id="conversation"></section></main>'
  await change(chooseModel(list(), conn.model), false)
  if (!s.pet && s.conn.needsKey) {
    settings(s)
    toast('上次没有保存密钥，请重新填写。')
    $('[name=key]')?.focus()
  }
  document.body.dataset.ready = 'true'
}
boot().catch(err => {
  $('#root').innerHTML =
    `<section class="fatal"><h1>SoulDock</h1><p>${e(safeError(err))}</p><button class="soft" id="try-again">重试</button></section>`
  $('#try-again').onclick = () => location.reload()
})
