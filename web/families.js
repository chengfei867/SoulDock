import { character, examples, chooseModel } from './cast.js'
import { $, icon, button, escape as e, modal, dialogTitle } from './ui.js'
import { thumbnail } from './community.js'

const names = {
  gpt: 'GPT',
  deepseek: 'DeepSeek',
  claude: 'Claude',
  kimi: 'Kimi',
  glm: 'GLM',
  grok: 'Grok',
  minimax: 'MiniMax',
  ernie: '文心 ERNIE',
  gemini: 'Gemini',
  qwen: 'Qwen',
  llama: 'Llama',
  mistral: 'Mistral',
  doubao: '豆包',
  hunyuan: '混元',
  local: '自定义',
}
const order = Object.keys(names)
export const labelFor = id => names[id] || '自定义'

// Model IDs remain the dispatch and persistence keys. Grouping affects only presentation.
export function byFamily(list, current = '', recent = {}, filter = '', meta = {}) {
  const grouped = new Map()
  const needle = filter.trim().toLowerCase()
  list.forEach((model, index) => {
    const family = character(model)
    const label = labelFor(family.id)
    const profile = meta[model] || {}
    const text = [model, profile.name || '', family.name, family.role, label, family.id]
      .join(' ')
      .toLowerCase()
    if (!text.includes(needle)) return
    if (!grouped.has(family.id)) grouped.set(family.id, { key: family.id, label, items: [] })
    grouped.get(family.id).items.push({ model, index })
  })
  return [...grouped.values()]
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))
    .map(group => {
      group.items.sort((a, b) =>
        b.model.localeCompare(a.model, 'en', { numeric: true, sensitivity: 'base' }),
      )
      const active = group.items.find(i => i.model === current)
      const preferred = group.items.find(i => i.model === recent[group.key])
      const recommended = chooseModel(group.items.map(m => m.model))
      const selected =
        active || preferred || group.items.find(i => i.model === recommended) || group.items[0]
      return { ...group, active: !!active, selected }
    })
}
export const groups = (s, query = '') =>
  byFamily(s.conn.base ? s.conn.models : examples, s.conn.model, s.recent, query, s.meta)

export function modelPicker(s) {
  const display = groups(s)
  const all = display.reduce((sum, g) => sum + g.items.length, 0)
  modal(
    `${dialogTitle('切换伙伴', s.conn.base ? `${display.length} 个系列 · ${all} 个模型　每张卡片下方可选版本` : '选择形象预览，连接服务后显示可用版本。')}
    <div class="searchrow">
      <label class="search">${icon('Search', 18)}<input id="search" aria-label="搜索模型或伙伴" placeholder="搜索系列、角色或完整模型名" spellcheck="false"></label>
      ${s.conn.base ? button('refresh', 'RefreshCw', '刷新模型列表', 'subtle') : ''}
      <button class="soft" data-action="settings">${icon('Plus', 16)}${s.conn.base ? '添加模型' : '连接服务'}</button>
    </div>
    <div id="model-list" class="tiles grouped"></div>`,
    'gallery',
  )
  function render() {
    const filter = $('#search').value
    $('#model-list').innerHTML =
      groups(s, filter)
        .map(group => {
          const { key, label, selected, active, items } = group
          const { model, index } = selected
          const profile = s.meta[model] || {}
          const c = character(model, profile.cast)
          const name = profile.name || c.name
          return `<div class="model-family ${active ? 'active' : ''}" data-family="${key}" style="--tint:${c.light};--color:${c.accent}">
          <button class="tile ${active ? 'selected' : ''}" title="${e(model)}" data-model-index="${index}" aria-pressed="${active}">
            <span class="tile-art">${thumbnail(c)}</span>
            <strong>${e(name)}</strong><span class="family-name">${label}${items.length > 1 ? ` · ${items.length} 个版本` : ''}</span>
            ${active ? icon('Check', 16) : ''}
          </button>
          <select class="variant" aria-label="${label} 模型版本" title="${e(model)}" ${items.length === 1 ? 'disabled' : ''}>
          ${items.map(item => `<option value="${item.index}" ${item.index === index ? 'selected' : ''}>${e(item.model)}</option>`).join('')}
          </select></div>`
        })
        .join('') || '<div class="empty-state">没有匹配的伙伴。可以搜索其他版本或手动添加模型。</div>'
  }
  render()
  $('#search').addEventListener('input', render)
  $('#search').focus()
}
