import {
  X,
  Plus,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  RefreshCw,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  MonitorUp,
  Settings2,
  Settings,
  ImagePlus,
  Camera,
  Video,
  VideoOff,
  ScreenShareOff,
  ScanEye,
  Activity,
  Monitor,
  Layers,
  Radio,
  Waves,
  Phone,
  PhoneOff,
  History,
  Trash2,
  Pencil,
  LayoutGrid,
  Sparkles,
  Copy,
  ArrowUp,
  ArrowRight,
  BookmarkPlus,
  BookHeart,
  Square,
  Play,
  Search,
  CheckCheck,
  LoaderCircle,
  Link2,
  Minimize2,
  PanelTopOpen,
  ChevronUp,
  Eye,
  EyeOff,
  Images,
  Orbit,
  RotateCcw,
  ArrowDown,
  Headphones,
  MessageSquarePlus,
  AudioLines,
  CircleAlert,
  Palette,
  Cable,
  UserRoundPen,
  MessageCircle,
  LockKeyhole,
  HelpCircle,
  Move,
  Undo2,
} from 'lucide'
import MarkdownIt from 'markdown-it'

const icons = {
  X,
  Plus,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  RefreshCw,
  Volume2,
  VolumeX,
  Mic,
  MicOff,
  MonitorUp,
  Settings2,
  Settings,
  ImagePlus,
  Camera,
  Video,
  VideoOff,
  ScreenShareOff,
  ScanEye,
  Activity,
  Monitor,
  Layers,
  Radio,
  Waves,
  Phone,
  PhoneOff,
  History,
  Trash2,
  Pencil,
  LayoutGrid,
  Sparkles,
  Copy,
  ArrowUp,
  ArrowRight,
  BookmarkPlus,
  BookHeart,
  Square,
  Play,
  Search,
  CheckCheck,
  LoaderCircle,
  Link2,
  Minimize2,
  PanelTopOpen,
  ChevronUp,
  Eye,
  EyeOff,
  Images,
  Orbit,
  RotateCcw,
  ArrowDown,
  Headphones,
  MessageSquarePlus,
  AudioLines,
  CircleAlert,
  Palette,
  Cable,
  UserRoundPen,
  MessageCircle,
  LockKeyhole,
  HelpCircle,
  Move,
  Undo2,
}
export function icon(id, size = 18) {
  const el = icons[id]
  if (!el) throw new Error('Unknown symbol: ' + id)
  const draw = ([name, props = {}, kids = []]) =>
    `<${name} ${Object.entries(props)
      .map(([k, v]) => `${k}="${v}"`)
      .join(' ')}>${kids.map(draw).join('')}</${name}>`
  return `<svg aria-hidden="true" class="icon ${id}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${el[2].map(draw).join('')}</svg>`
}

export const $ = selector => document.querySelector(selector)
export const escape = s =>
  String(s ?? '').replace(
    /[&<>"']/g,
    v => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[v],
  )
export const button = (action, symbol, label, classes = '', size = 18) =>
  `<button class="ic ${classes}" type="button" title="${escape(label)}" aria-label="${escape(label)}" data-action="${action}">${icon(symbol, size)}</button>`

export const brand = `<svg viewBox="0 0 36 36" width="28" height="28" aria-hidden="true"><path fill="currentColor" d="M17 1C11 8 0 14 0 23c0 8 11 13 18 10 6 3 18-2 18-10 0-9-11-15-17-22-1-1-1-1-2 0Z"/><path d="M18 8Q20 18 29 20Q20 21 18 30Q16 21 7 20Q16 18 18 8" fill="#7974dc"/></svg>`

export function native(action, args = {}) {
  const bridge = globalThis.webkit?.messageHandlers?.dock
  if (bridge)
    return bridge.postMessage({ action, ...args }).catch(error => {
      throw new Error(error?.message || String(error))
    })
  if (action === 'boot') return Promise.resolve({ base: '', models: [], model: '', demo: true })
  if (action === 'drag') return Promise.resolve()
  return Promise.reject(new Error('网页预览不连接模型。请使用 macOS 版 SoulDock。'))
}

const md = new MarkdownIt({ html: false, linkify: false, breaks: true, typographer: false })
md.disable(['image', 'link', 'autolink'])
export const format = text => md.render(text)
let timer
export function toast(message) {
  const el = $('#toast')
  const layer = $('#modal[open]') || document.body
  layer.append(el)
  el.textContent = message
  el.classList.add('visible')
  clearTimeout(timer)
  timer = setTimeout(() => el.classList.remove('visible'), 3500)
}
export function modal(content, kind = '') {
  const el = $('#modal')
  document.body.append($('#toast'))
  el.className = kind
  el.innerHTML = content
  if (!el.open) el.showModal()
}
export function closeModal() {
  const el = $('#modal')
  document.body.append($('#toast'))
  el.close()
  el.replaceChildren()
}
export function dialogTitle(title, hint = '') {
  return `<div class="modal-title"><div><h2>${escape(title)}</h2>${hint ? `<small>${escape(hint)}</small>` : ''}</div>${button('close', 'X', '关闭')}</div>`
}

export function safeError(err) {
  return (err?.message || '操作没有完成，请稍后重试。').replace(/sk-[\w-]{6,}/gi, '***').slice(0, 220)
}
export const clock = value =>
  new Date(value).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
export const day = value =>
  new Date(value).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
