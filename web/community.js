import { character } from './cast.js'
import { portrait } from './portrait.js'
import { modal, dialogTitle, escape as e, icon } from './ui.js'

const stills = new Map()
export function loadPhotos(photos = {}) {
  for (const value of stills.values()) URL.revokeObjectURL(value)
  stills.clear()
  for (const [id, bytes] of Object.entries(photos)) {
    if (!/^[a-z]+$/.test(id) || typeof bytes !== 'string' || bytes.length > 900000) continue
    const img = new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))], { type: 'image/jpeg' })
    stills.set(id, URL.createObjectURL(img))
  }
}

export function community(c) {
  return stills.has(c.id)
}
const crops = {
  gpt: [46, 16, 54],
  deepseek: [49, 15, 57],
  claude: [49, 14, 50],
  glm: [53, 16, 54],
  ernie: [49, 14, 57],
  minimax: [47, 15, 64],
  grok: [61, 20, 58],
  kimi: [49, 16, 55],
  gemini: [50, 13, 59],
  qwen: [52, 13, 54],
  doubao: [50, 13, 60],
  mistral: [52, 14, 53],
}
export function thumbnail(c) {
  if (!community(c)) return portrait(c, true)
  const [x, y, width] = crops[c.id] || [50, 15, 60]
  return `<span class="photo-thumb" style="--cx:${x}%;--cy:${y}%;--span:${(10000 / width).toFixed(2)}%"><img src="${stills.get(c.id)}" alt="" draggable="false"></span>`
}

// The source JPEG is kept intact. A flood fill removes the contiguous paper
// around the drawing, never applying a global white threshold to clothes/eyes.
function cutPaper(image, family) {
  const { width: w, height: h, data: d } = image
  const n = w * h,
    q = new Uint32Array(n),
    mask = new Uint8Array(n)
  let head = 0,
    tail = 0
  function visit(i) {
    if (mask[i]) return
    mask[i] = 1
    const j = i * 4,
      r = d[j],
      g = d[j + 1],
      b = d[j + 2]
    const low = Math.min(r, g, b)
    if (low < 231 || Math.max(r, g, b) - low > 15) return
    mask[i] = 2
    q[tail++] = i
  }
  for (let x = 0; x < w; x++) {
    visit(x)
    visit(n - x - 1)
  }
  for (let y = 0; y < h; y++) {
    visit(y * w)
    visit(y * w + w - 1)
  }
  while (head < tail) {
    const i = q[head++],
      x = i % w
    d[i * 4 + 3] = 0
    if (x > 0) visit(i - 1)
    if (x < w - 1) visit(i + 1)
    if (i >= w) visit(i - w)
    if (i < n - w) visit(i + w)
  }
  for (let i = w + 1; i < n - w - 1; i++) {
    if (mask[i] !== 1) continue
    const j = i * 4,
      low = Math.min(d[j], d[j + 1], d[j + 2])
    if (low > 144) d[j + 3] = Math.round(((248 - low) * 255) / 104)
  }
  // A few isolated paper islands between long hair and the background are
  // completely surrounded by line work. Leave white clothing and eyes alone.
  if (family === 'deepseek' || family === 'gpt') {
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const u = x / w,
          v = y / h,
          i = 4 * (y * w + x)
        const exterior =
          family === 'deepseek'
            ? (u < 0.297 && v > 0.22 && v < 0.5) || (u < 0.41 && v > 0.864)
            : v > 0.2 && v < 0.5 && (u < 0.29 || u > 0.73)
        if (!exterior || d[i + 3] === 0) continue
        const min = Math.min(d[i], d[i + 1], d[i + 2]),
          max = Math.max(d[i], d[i + 1], d[i + 2])
        if (min > 238 && max - min < 7) d[i + 3] = Math.min(d[i + 3], Math.max(0, (250 - min) * 21))
      }
  }
  return image
}

// Each model in a family keeps the same original still. Its clock-face marks,
// accent and surrounding constellation distinguish the individual version.
export function seal(c) {
  const points = []
  for (let i = 0; i < 8; i++) {
    const v = (c.seed >>> (i * 4)) & 15
    const angle = (v / 16 + i * 3.2) * 0.59 + i * 0.2
    const x = 54 + Math.cos(angle) * (25 + v),
      y = 54 + Math.sin(angle) * (24 + v)
    points.push([x.toFixed(1), y.toFixed(1)])
  }
  return `<svg class="seal" viewBox="0 0 108 108" aria-hidden="true"><circle cx="54" cy="54" r="50" fill="${c.coat}" fill-opacity=".34" stroke="#fff9" stroke-width="1.3"/><circle cx="54" cy="54" r="44" fill="none" stroke="#fff5" stroke-dasharray="1 4"/><polyline points="${points.map(a => a.join(',')).join(' ')}" stroke="#fff9" stroke-width="2.1" fill="none"/>${points.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 3 : 4.5}" fill="${i % 3 ? 'white' : '#ffdc89'}"/>`).join('')}</svg>`
}

export async function stillPortrait(container, c, valid) {
  const photo = new Image()
  photo.src = stills.get(c.id)
  await photo.decode()
  if (!valid()) return
  const canvas = document.createElement('canvas')
  canvas.width = photo.naturalWidth
  canvas.height = photo.naturalHeight
  canvas.className = 'still-portrait'
  canvas.setAttribute('aria-label', c.name + ' · 社区立绘')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(photo, 0, 0)
  const bitmap = ctx.getImageData(0, 0, canvas.width, canvas.height)
  ctx.putImageData(cutPaper(bitmap, c.id), 0, 0)
  container.innerHTML = seal(c)
  container.append(canvas)
  container.classList.add('has-still')
}

export function collection(state) {
  const personal = !!stills.size
  const rows = ['GPT', 'DeepSeek', 'Claude', 'GLM', 'Kimi', 'Grok', 'MiniMax', 'ERNIE']
  modal(
    `${dialogTitle('立绘与来源', '形象随模型家族切换，同系列用版本星纹区分。')}
    <div class="form-body collection">
      <div class="source-preview">${rows.map((name, i) => `<div>${thumbnail(character(name))}<b>${e(character(name).name)}</b></div>`).join('')}</div>
      <section><h3>${icon('Sparkles', 17)} 原创动态版 ${!personal ? '<em>使用中</em>' : ''}</h3>
        <p>内置矢量角色，支持眨眼、跟随和说话口型。</p>
        ${personal ? '<button class="soft" data-action="vectors">切换为动态立绘</button>' : ''}</section>
      <section><h3>${icon('Images', 17)} 社区静态版 ${personal ? '<em>使用中</em>' : ''}</h3>
        <p>ZipZipPipe《AI 娘化》系列。DeepSeek 原角色「溟月」由上善无形设计，女仆造型由 ZipZipPipe 二创，按 CC BY-NC-SA 4.0 使用。部分设定补全来自 lmy414，图集整理自 Wulx2050。</p>
        <p>12 张配图仅供个人非商业使用。保留原文件，显示时裁切、去白底并附加版本星纹。其他模型仍用内置立绘。自定义导入优先。</p>
        <div class="button-row"><button class="link" data-action="credits">查看署名与许可</button>
        ${personal ? '' : `<button class="primary" data-action="community">${state.installed ? '切换为社区立绘' : '下载个人立绘 · 3.3 MB'}</button>`}</div>
        ${!state.installed ? '<small>仅点击下载时访问 GitHub，不会向其发送模型信息或密钥。</small>' : ''}</section>
      <div class="error" role="alert"></div>
    </div>`,
    'collection-dialog',
  )
}
