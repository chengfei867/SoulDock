import { $, icon, native, safeError, escape as e, modal, dialogTitle, closeModal, toast } from './ui.js'

// One visual source per call. No background polling or unattended uploads.
let generation = 0
let selected = ''
let sharing = false
export const visualSource = () => (sharing ? selected : '')
export function callOptions(state) {
  const local = state.record.recognizer === 'mlx'
  modal(
    `${dialogTitle('开始通话', state.conn.model)}
    <div class="form-body call-options">
      <p>每次停顿后自动发送转写，听完回复即可接着说。你可以随时挂断。</p>
      <div class="switches call-modes">
      ${[
        ['', 'Mic', '仅语音'],
        ['window', 'MonitorUp', '共享窗口'],
        ['camera', 'Camera', '摄像头'],
      ]
        .map(
          ([id, symbol, label]) =>
            `<button data-source="${id}" aria-pressed="${!id}">${icon(symbol, 17)}${label}</button>`,
        )
        .join('')}
      </div>
      <div id="frame-preview"></div>
      <small>${local ? '使用本机 MLX Whisper。' : '使用系统听写，可能需要 Apple 在线服务。'}${state.record.vision ? '如带画面，由 ' + e(state.record.vision) + ' 辅助看图，每轮增加一次调用。' : '对话和看图均消耗当前模型额度。'}</small>
      <div class="form-footer"><button class="soft" data-action="close">取消</button><button class="primary" data-action="startCall">${icon('Phone', 16)}开始通话</button></div>
    </div>`,
    'dial',
  )
  const dialog = $('#modal')
  dialog.addEventListener(
    'close',
    () => {
      if (!state.calling) releaseVisual()
    },
    { once: true },
  )
  for (const b of dialog.querySelectorAll('[data-source]')) {
    b.onclick = () => choose(b.dataset.source)
  }
}
async function choose(kind) {
  const token = ++generation
  selected = ''
  const preview = $('#frame-preview')
  const go = $('[data-action=startCall]')
  const tabs = [...document.querySelectorAll('[data-source]')]
  const mark = current =>
    tabs.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.source === current)))
  mark(kind)
  preview.innerHTML = ''
  if (!kind) {
    go.disabled = false
    await native('endVisual')
    return
  }
  go.disabled = true
  preview.innerHTML = `<small>${icon('LoaderCircle', 14)} 正在准备预览…</small>`
  try {
    const image = await native('startVisual', { kind })
    if (token !== generation || !$('#modal').open) return
    if (!image) {
      preview.innerHTML = ''
      mark('')
      return
    }
    selected = kind
    const img = new Image()
    img.src = 'data:image/jpeg;base64,' + image
    img.alt = '本地预览，尚未发送'
    const hint = document.createElement('p')
    hint.textContent = '当前仅在本机预览。开始通话后，每次发言结束时会将一帧最新画面连同文字发送给模型。'
    preview.replaceChildren(img, hint)
  } catch (error) {
    if (token === generation) {
      mark('')
      preview.innerHTML = ''
      toast(safeError(error))
    }
  } finally {
    if (token === generation) go.disabled = false
  }
}
export function beginCall() {
  sharing = !!selected
  closeModal()
}
export async function turnImage() {
  if (!sharing) return null
  const token = generation
  const image = await native('visualFrame')
  if (!image || token !== generation || !sharing) throw Error('画面共享已停止。')
  return image
}
export function releaseVisual() {
  generation++
  selected = ''
  sharing = false
  return native('endVisual').catch(() => {})
}
