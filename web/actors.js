import { createPlayer, parseRigManifest } from 'banana-live2d-player'
import { community, stillPortrait } from './community.js'
import { icon, escape as e } from './ui.js'

let player,
  frame,
  renderVersion = 0
export async function mount(container, character, artwork) {
  const version = ++renderVersion
  player?.destroy()
  player = null
  cancelAnimationFrame(frame)
  container.classList.remove('has-still')
  const placeholder = () => {
    container.innerHTML = `<span class="art-empty" data-key="${e(character.id)}">${icon('Images', 28)}<strong>${e(character.name)}</strong><small>查看社区立绘</small></span>`
  }
  placeholder()
  if (!artwork && community(character)) {
    container.replaceChildren()
    try {
      await stillPortrait(container, character, () => version === renderVersion)
    } catch {
      if (version === renderVersion) placeholder()
    }
    return
  }
  if (!artwork) return
  if (artwork.image?.startsWith('data:image/png;base64,')) {
    const image = new Image()
    image.className = 'portrait-image'
    image.alt = ''
    image.src = artwork.image
    await image.decode()
    if (version === renderVersion) container.replaceChildren(image)
    return
  }
  const { rig, textures } = artwork
  const manifest = parseRigManifest(rig, 'souldock', { maxParts: 400, maxCanvasDim: 8192 })
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 1280
  canvas.className = 'rig'
  const next = await createPlayer(canvas, {
    manifest,
    autoBlink: true,
    autoBreath: true,
    cursorFollow: true,
    autoPlay: false,
    resolveAssetUrl(src) {
      const url = Object.hasOwn(textures, src) && textures[src]
      if (!url || !/^data:image\/(png|webp|jpeg);base64,/.test(url)) throw Error('缺少本地贴图')
      return url
    },
  })
  if (version !== renderVersion) {
    next.destroy()
    return
  }
  player = next
  container.replaceChildren(canvas)
  let last = performance.now()
  function tick(now) {
    const delta = now - last
    if (delta >= 32) {
      const speaking =
        document.body.classList.contains('speaking') && !document.body.classList.contains('rendering')
      const value = Number(document.documentElement.style.getPropertyValue('--mouth-level'))
      next.setParam(
        'ParamMouthOpenY',
        speaking ? (value > 0.04 ? value : 0.48 + 0.35 * Math.sin(now / 63)) : 0,
      )
      next.step(Math.min(0.06, delta / 1000))
      last = now
    }
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
}
export function follow(e) {
  const stage = document.getElementById('stage')
  if (!stage || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const rect = stage.getBoundingClientRect()
  const px = Math.max(-1, Math.min(1, ((e.clientX - rect.left - rect.width / 2) / rect.width) * 2))
  const py = Math.max(-1, Math.min(1, ((e.clientY - rect.top - rect.height / 2) / rect.height) * 2))
  stage.style.setProperty('--drift-x', -6 * px + 'px')
  stage.style.setProperty('--drift-y', -4 * py + 'px')
}
let smile
export function react() {
  clearTimeout(smile)
  const name = document.querySelector('.identity h1')?.textContent
  const response = document.getElementById('stage-reaction')
  if (response)
    response.textContent =
      name === '大肥鱼' ? '我在这里呀' : name === '龙娘' ? '我在，怎么啦？' : '我在听'
  document.body.classList.add('delighted')
  smile = setTimeout(() => document.body.classList.remove('delighted'), 1650)
}
