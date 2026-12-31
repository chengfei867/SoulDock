import { escape as e, icon, native } from './ui.js'
const recommendations = {
  gpt: ['dragon', 'natural', 0.48, 1],
  deepseek: ['whale', 'bright', 0.47, 1.01],
  claude: ['mist', 'calm', 0.49, 1],
  kimi: ['luna', 'soft', 0.47, 1.02],
  glm: ['rain', 'calm', 0.51, 0.99],
  grok: ['copper', 'bright', 0.51, 1.01],
  minimax: ['morning', 'bright', 0.49, 1.03],
  ernie: ['wave', 'soft', 0.47, 1],
  gemini: ['copper', 'bright', 0.51, 1.05],
  qwen: ['mist', 'natural', 0.49, 0.96],
}
export function resolveVoice(state, profile = state.record) {
  const [preset, style, rate, pitch] = recommendations[state.character.id] || [
    'mist',
    'natural',
    0.48,
    1,
  ]
  const follows = !profile.voice || profile.voice === 'auto'
  const local = state.localSpeakers?.some(a => a.id === 'local/' + preset)
  return {
    voice: follows ? (local ? 'local/' + preset : '') : profile.voice === 'system' ? '' : profile.voice,
    style: profile.style || style,
    rate: Number(profile.rate || rate),
    pitch: Number(profile.pitch || pitch),
  }
}

export function voiceTitle(state, profile = state.record) {
  const settings = resolveVoice(state, profile)
  const v = [...(state.localSpeakers || []), ...state.voices].find(a => a.id === settings.voice)
  return v ? v.name : '系统中文'
}
const attr = (selected, value) => (selected === value ? 'selected' : '')
export function voiceForm(state, live = false) {
  const p = state.record
  const v = resolveVoice(state)
  const group = (label, items) =>
    items?.length
      ? `<optgroup label="${label}">${items.map(row => `<option value="${e(row.id)}" ${attr(p.voice, row.id)}>${e(row.name)}${row.id.startsWith('local/') ? '' : ' · ' + e(row.lang)}</option>`).join('')}</optgroup>`
      : ''
  return `<form id="audio" class="voice-form">
    <div class="speaker-row"><div><small>${e(state.character.name)} · 当前声线</small><h3 id="voice-name">${e(voiceTitle(state))}</h3></div>
      <button type="button" class="soft" data-action="sample">${icon('Play', 16)}试听</button></div>
    <div class="tone-grid">
    <label>回复声线<select name="voice">
      <option value="auto" ${attr(p.voice, 'auto')}>跟随角色</option>
      <option value="system" ${attr(p.voice, 'system')}>macOS 默认中文</option>
      ${group('本地社区声线', state.localSpeakers)}${group('系统语音', state.voices)}
    </select></label>
    <label>语音识别<select name="recognizer">
      <option value="system">Apple 听写 · 中文</option>
      <option value="en-US" ${attr(p.recognizer, 'en-US')}>Apple 听写 · 英文</option>
      <option value="mlx" ${attr(p.recognizer, 'mlx')} ${state.localVoice ? '' : 'disabled'}>MLX Whisper · ${state.localVoice ? '本机离线' : '未安装'}</option>
    </select></label>
    </div>
    <div class="tone-grid">
      <label>语气<select name="style">${[
        ['natural', '自然'],
        ['soft', '轻柔'],
        ['bright', '活泼'],
        ['calm', '沉稳'],
      ]
        .map(([k, name]) => `<option value="${k}" ${attr(v.style, k)}>${name}</option>`)
        .join('')}</select></label>
      <label>停顿后发送<select name="gap">${[
        [0.7, '0.7 秒'],
        [1.1, '1.1 秒'],
        [1.6, '1.6 秒'],
        [2.3, '2.3 秒'],
      ]
        .map(([k, name]) => `<option value="${k}" ${attr(p.gap || 1.1, k)}>${name}</option>`)
        .join('')}</select></label>
    </div>
    <div class="tone-grid">
      <label>语速 <output>${(v.rate / 0.48).toFixed(2)}×</output><input type="range" name="rate" min="0.36" max="0.63" step="0.01" value="${v.rate}"></label>
      <label>音高 <output>${v.pitch.toFixed(2)}×</output><input type="range" name="pitch" min="0.86" max="1.17" step="0.01" value="${v.pitch}"></label>
    </div>
    <section class="device-panel">
      <div class="device-row"><strong>本机设备</strong><div class="spacer"></div><button type="button" data-action="testInput" class="link">测试麦克风</button></div>
      <div class="device-flags" aria-label="本机权限状态"></div>
      <div class="meter-test" hidden><meter min="0" max="1" value="0"></meter><small role="status">请说句话。测试约 4 秒，不保存、不上传。</small></div>
    </section>
    <label class="check"><input name="auto" type="checkbox" ${p.auto ? 'checked' : ''}>文字聊天收到回复时也朗读</label>
    <small>${state.localSpeakers?.length ? '白龙和大肥鱼使用社区合成参考音，限个人非商用。其余本地声线来自 Kokoro。' : '可选的本机配音包未安装，当前仅提供系统声线。'} <button class="link" type="button" data-action="voiceCredits">来源与许可</button></small>
    ${
      live
        ? `<label>看图助手<select name="vision"><option value="">当前模型直接看图</option>${state.conn.models
            .filter(m => m !== state.conn.model)
            .map(m => `<option value="${e(m)}" ${m === p.vision ? 'selected' : ''}>${e(m)}</option>`)
            .join('')}</select></label><small>改用助手后，每次带图提问会多请求一次图片描述。</small>`
        : ''
    }
    <div class="form-footer"><button type="button" class="link" data-action="resetTone">恢复推荐</button><button class="primary">${live ? '保存并返回通话' : '保存设置'}</button></div>
  </form>`
}
export function onAudioInput(state, el) {
  if (!el.closest('#audio')) return
  if (el.type === 'range')
    el.closest('label').querySelector('output').textContent =
      (Number(el.value) / (el.name === 'rate' ? 0.48 : 1)).toFixed(2) + '×'
  if (el.name === 'voice') {
    const profile = { ...state.record, voice: el.value }
    document.querySelector('#voice-name').textContent = voiceTitle(state, profile)
  }
}
export function readVoice(form) {
  const data = new FormData(form)
  return {
    voice: data.get('voice'),
    style: data.get('style'),
    rate: Number(data.get('rate')),
    pitch: Number(data.get('pitch')),
    gap: Number(data.get('gap')),
    auto: data.has('auto'),
    recognizer: data.get('recognizer'),
  }
}

export async function deviceFlags() {
  const target = document.querySelector('#audio .device-flags')
  if (!target) return
  const status = await native('permissions').catch(() => null)
  if (!status || !target.isConnected) return
  const labels = {
    new: '待授权',
    allowed: '已授权',
    denied: '未授权',
    restricted: '受限',
    picker: '按选择共享',
    available: '可用',
  }
  target.innerHTML = [
    ['mic', '麦克风'],
    ['camera', '摄像头'],
    ['screen', '屏幕'],
    ...(status.speech === 'denied' ? [['speech', '听写']] : []),
  ]
    .map(
      ([kind, name]) =>
        '<button type="button" title="打开隐私设置" data-action="privacy" data-kind="' +
        kind +
        '" class="flag ' +
        e(status[kind]) +
        '">' +
        name +
        ' · ' +
        (labels[status[kind]] || '待检查') +
        '</button>',
    )
    .join('')
}
export function testReading(ev) {
  const panel = document.querySelector('#audio .meter-test')
  if (!panel) return
  panel.hidden = false
  panel.querySelector('meter').value = ev.level
  if (ev.done) {
    panel.querySelector('small').textContent =
      ev.error ||
      (ev.ok ? '麦克风有输入，可以开始通话。' : '未检测到清晰输入，请核对系统的声音输入设备。')
    deviceFlags()
  }
}
