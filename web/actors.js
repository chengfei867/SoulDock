import { createPlayer, parseRigManifest } from 'banana-live2d-player'
import { community, stillPortrait } from './community.js'
import { portrait } from './portrait.js'

let player,
  frame,
  renderVersion = 0
export async function mount(container, character, artwork) {
  const version = ++renderVersion
  player?.destroy()
  player = null
  cancelAnimationFrame(frame)
  container.classList.remove('has-still')
  container.innerHTML = portrait(character)
  if (!artwork && community(character)) {
    container.replaceChildren()
    try {
      await stillPortrait(container, character, () => version === renderVersion)
    } catch {
      if (version === renderVersion) container.innerHTML = portrait(character)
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
      const speaking = document.body.classList.contains('speaking')
      next.setParam('ParamMouthOpenY', speaking ? 0.48 + 0.35 * Math.sin(now / 63) : 0)
      next.step(Math.min(0.06, delta / 1000))
      last = now
    }
    frame = requestAnimationFrame(tick)
  }
  frame = requestAnimationFrame(tick)
}
export function follow(e) {
  const rect = document.querySelector('#actor')?.getBoundingClientRect()
  if (!rect) return
  const x = Math.min(1, Math.max(-1, (e.clientX - rect.left - rect.width * 0.5) / rect.width))
  const y = Math.min(1, Math.max(-1, (e.clientY - rect.top - rect.height * 0.4) / rect.height))
  document.documentElement.style.setProperty('--lookX', x * 5 + 'px')
  document.documentElement.style.setProperty('--lookY', y * 3 + 'px')
  document.documentElement.style.setProperty('--tilt', x * 2.8 + 'deg')
}
let smile
export function react() {
  clearTimeout(smile)
  document.body.classList.add('delighted')
  smile = setTimeout(() => document.body.classList.remove('delighted'), 1250)
}
