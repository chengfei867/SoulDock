import { $, icon, button, escape as e, modal, dialogTitle, day, clock } from './ui.js'
import { character, families } from './cast.js'
import { thumbnail, community } from './community.js'

export function connection(profile, inline = false) {
  const entered = !!profile.base
  const hasKey = entered && profile.hasKey
  const protocols = [
    ['auto', '自动识别'],
    ['chat', 'Chat Completions'],
    ['responses', 'Responses'],
    ['messages', 'Anthropic Messages'],
    ['gemini', 'Gemini'],
  ]
  return `<form id="connection" autocomplete="off">
    ${inline ? '' : '<div class="section-label">模型服务</div>'}
    <label>API 根地址<input name="base" type="url" spellcheck="false" autocomplete="off" required value="${e(profile.base)}" placeholder="https://your-provider.com/v1"></label>
    <label>API 密钥<span class="inline-hint">本地服务可留空</span>
      <span class="key-input"><input name="key" type="password" placeholder="${hasKey ? '已配置，留空沿用' : '输入服务商提供的密钥'}" spellcheck="false" autocomplete="new-password">${button('reveal', 'Eye', '显示或隐藏密钥')}</span></label>
    <div class="connection-row">
      <label>协议<select name="mode">${protocols.map(([k, v]) => `<option value="${k}" ${profile.mode === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label>模型 ID<span class="inline-hint">可选</span><input type="text" name="manual" spellcheck="false" placeholder="留空获取模型列表"></label>
    </div>
    <div class="switches">
      <label class="check"><input type="checkbox" name="remember" ${profile.remember ? 'checked' : ''}>钥匙串保存密钥</label>
      <label class="check"><input type="checkbox" name="stream" ${profile.stream !== false ? 'checked' : ''}>流式回复</label>
    </div>
    <div class="error" role="alert"></div>
    <div class="form-footer">
      ${entered ? '<button type="button" class="danger link" data-action="disconnect">断开并移除密钥</button>' : ''}
      <button class="primary" type="submit">${inline ? '连接并获取模型' : '应用连接'} ${icon('ArrowRight', 16)}</button>
    </div>
    <p class="footnote">${icon('LockKeyhole', 13)} 密钥只发往你填写的服务。更换地址后请重新输入。</p>
    </form>`
}

export { modelPicker } from './families.js'
import { voiceForm } from './voicing.js'

export function settings(s, section = 'network') {
  const c = s.character,
    p = s.record
  const nav = [
    ['network', 'Cable', '模型服务'],
    ['character', 'Palette', '形象与个性'],
    ['audio', 'AudioLines', '语音'],
  ]
  const title = dialogTitle('偏好设置')
  modal(
    `${title}<div class="tabstrip">${nav.map(([id, symbol, label]) => `<button class="${section === id ? 'active' : ''}" data-section="${id}" ${!s.conn.base && id !== 'network' ? 'disabled' : ''}>${icon(symbol, 16)}${label}</button>`).join('')}</div><div class="form-body"></div>`,
    'preferences',
  )
  if (section === 'network') {
    $('.form-body').innerHTML = connection(s.conn)
    return
  }
  if (section === 'character') {
    $('.form-body').innerHTML = `<form id="personalize">
      <div class="artchoice"><div class="tile-art" style="--tint:${c.light}">${thumbnail(c)}</div>
      <div><h3>${e(s.conn.model)}</h3>
      <p>${s.art ? '已使用自定义素材' : community(c) ? '社区静态立绘' : '可导入本地形象'} · 本地保存</p>
      <div class="button-row"><button type="button" class="soft" data-action="art">${icon('Images', 15)}导入形象</button>
      ${s.art ? '<button type="button" class="link" data-action="resetArt">恢复默认</button>' : ''}</div></div></div>
      <small>支持透明 PNG、JPEG 和 Banana Live2D 的 rig.json。请使用有权使用的本地素材。</small>
      <div class="connection-row">
        <label>称呼<input name="name" value="${e(p.name)}" placeholder="${c.name}" maxlength="24"></label>
        <label>社区形象<select name="cast"><option value="">按模型匹配</option>${families.map(a => `<option value="${a.id}" ${p.cast === a.id ? 'selected' : ''}>${a.name} · ${a.role}</option>`).join('')}</select></label>
      </div>
      <label>性格与说话方式<textarea rows="4" name="persona" maxlength="2500" placeholder="${e(c.personality)}">${e(p.persona)}</textarea></label>
      <label>本模型的接口协议<select name="protocol"><option value="">跟随服务</option>
      ${[
        ['auto', '自动识别'],
        ['chat', 'Chat Completions'],
        ['messages', 'Anthropic Messages'],
        ['responses', 'Responses'],
        ['gemini', 'Gemini'],
      ]
        .map(
          ([id, label]) =>
            `<option value="${id}" ${p.protocol === id ? 'selected' : ''}>${label}</option>`,
        )
        .join('')}</select></label>
      <label>看图助手<span class="inline-hint">可选</span>
        <select name="vision">
          <option value="">当前模型直接看图</option>
          ${s.conn.models
            .filter(m => m !== s.conn.model)
            .map(m => `<option value="${e(m)}" ${p.vision === m ? 'selected' : ''}>${e(m)}</option>`)
            .join('')}
        </select></label>
      <small>纯文字模型可指定同一服务中的视觉模型。每张图多一次请求。助手只收到图片和固定描述指令，当前伙伴只收到文字描述。</small>
      <div class="form-footer"><button class="primary">保存设置</button></div>
    </form>`
    return
  }
  $('.form-body').innerHTML = voiceForm(s)
}

export function history(s) {
  modal(`${dialogTitle('对话记录', s.conn.model)}
    <div class="form-body"><button class="soft full" data-action="new">${icon('MessageSquarePlus')}新建对话</button>
      ${s.record.threads
        .map(
          (
            thread,
            i,
          ) => `<div class="history-line ${i === 0 ? 'current' : ''}"><button class="history-item" data-thread="${i}"><strong>${e(thread.lines.find(x => x.role === 'user')?.text?.slice(0, 55) || '新对话')}</strong>
      <small>${day(thread.ts)} ${clock(thread.ts)} · ${thread.lines.length} 条消息</small></button><button title="删除本次对话" aria-label="删除本次对话" class="ic delete" data-remove="${i}">${icon('Trash2', 16)}</button></div>`,
        )
        .join('')}
    </div>`)
}

export function notes(s) {
  const arr = s.record.notes
  modal(`${dialogTitle('长期记忆', '仅随当前模型的下一条消息发送，保存在这台 Mac。')}
    <div class="form-body">
    <form id="note" class="note"><textarea name="note" maxlength="360" rows="3" aria-label="新增记忆" placeholder="例如，我习惯用中文交流，喜欢简短的回答。" required></textarea>
    <div class="button-row"><small>${arr.length} / 30 条</small><button class="primary">${icon('Plus', 16)}记住</button></div></form>
    ${arr.map((note, i) => `<div class="history-line note-item"><p>${e(note)}</p><button class="ic delete" aria-label="删除记忆" data-forget="${i}">${icon('Trash2', 16)}</button></div>`).join('') || '<div class="empty-state">你也可以把聊天里的一条消息存为记忆。</div>'}
    </div>`)
}
