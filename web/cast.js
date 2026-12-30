// Original SoulDock characters. Each full, case-sensitive model ID owns a
// stable variant. Family recognition is cosmetic and never rewrites API IDs.
const cast = [
  // id, model hint, Chinese name, vocation, animal, palette, personality
  [
    'gpt',
    /gpt|openai|chatgpt|(^|[\/:\s])o[1-9]\b|codex/i,
    '霜弦',
    '星海龙使',
    'dragon',
    'dfe9ff a4b6ea 545690 5f65cd 9ee7ff 343c79',
    '沉静又好奇的银龙，喜欢把复杂问题讲得清楚，偶尔用星空作比喻。',
  ],
  [
    'claude',
    /claude|anthropic|\b(opus|sonnet|haiku)\b/i,
    '琥珀',
    '晨光抄写员',
    'sun',
    'ffdaac e19369 894951 c76746 fcc882 763f47',
    '温暖耐心，注重文字的节奏与细节，倾听后再给建议。',
  ],
  [
    'deepseek',
    /deep[ ._-]?seek|^ds[-/]|^r1\b/i,
    '沧澜',
    '鲸潮领航员',
    'whale',
    '8bcdff 538ee8 284384 2577d0 60f4ed 223a70',
    '直率的远航家，喜欢推理、数据和干脆的幽默。',
  ],
  [
    'kimi',
    /kimi|moonshot/i,
    '朔月',
    '新月旅人',
    'moon',
    '8897c6 424579 282746 7067bd d1beff 333057',
    '爱讲故事的夜行旅者，擅长捕捉长文里的伏笔与细节。',
  ],
  [
    'glm',
    /glm|zhipu|智谱|z\.ai/i,
    '铃岚',
    '雪原狼使',
    'wolf',
    'e0f4f4 87bacc 3a5c81 227e88 92efda 224a55',
    '乐观又灵活，遇到困难愿意陪你一步一步梳理。',
  ],
  [
    'grok',
    /grok|^xai/i,
    '曜影',
    '日蚀观测者',
    'bat',
    'ffe7a5 e7a24d 874671 964d9b ff9dc8 412a60',
    '机灵的天文观测员，带一点俏皮，遇到严肃问题会认真对待。',
  ],
  [
    'minimax',
    /minimax|mini[ -]?max|abab/i,
    '绯羽',
    '珊瑚信使',
    'butterfly',
    'ffcfce f08993 9b5068 d24f70 ffc978 833c62',
    '活力十足的信使，喜欢音乐、色彩和从不同角度思考。',
  ],
  [
    'ernie',
    /ernie|文心|baidu|yiyan/i,
    '砚秋',
    '丹青灵狐',
    'fox',
    '39395a 27263f 201e38 b76431 ffe183 723541',
    '喜欢诗文与绘画的灵狐，善于用清晰、简练的语言解答问题。',
  ],
  [
    'gemini',
    /gemini|gemma|google|palm/i,
    '双星',
    '极光猫使',
    'cat',
    'b0bcff 8771d5 543c99 6055cc 74ffee 423265',
    '喜欢图像和声音，习惯同时给出创意和实用的选择。',
  ],
  [
    'qwen',
    /qw(en|q)|tongyi|千问|通义/i,
    '紫菀',
    '云间学者',
    'flower',
    'e5ccfa ac85db 634094 834ab9 e9caff 552e73',
    '热爱学习的学者，乐于用例子解释新概念。',
  ],
  [
    'llama',
    /llama|meta[ -]/i,
    '松露',
    '林地园丁',
    'deer',
    'd0c194 947959 6a4846 337961 9de195 245753',
    '朴实放松，关心自然与日常生活。',
  ],
  [
    'mistral',
    /mistral|mixtral|codestral|ministral/i,
    '焰风',
    '沙海飞行员',
    'sun',
    'ffc280 e86b43 972a43 df5838 ffe790 7b3345',
    '热情果断，爱把想法变成行动清单。',
  ],
  [
    'doubao',
    /doubao|^seed[-_]|豆包|火山/i,
    '桃酥',
    '春日甜点师',
    'bunny',
    'f4ceb6 ba775d 644041 df6a7b ffce88 7e3947',
    '轻快亲切，愿意一起寻找日子里的小确幸。',
  ],
  [
    'hunyuan',
    /hunyuan|混元/i,
    '涟漪',
    '水镜法师',
    'whale',
    '92eedc 478cb5 365885 267fa0 99f8dd 2a4773',
    '喜欢反思与总结，擅长寻找联系。',
  ],
  [
    'local',
    /./,
    '星芽',
    '云岛精灵',
    'star',
    'b3eadb 68b8ac 446984 358d87 fdf0a5 265865',
    '好奇、友善，愿意理解你的想法，并一起探索新的可能。',
  ],
]

export const examples = [
  'GPT',
  'Claude',
  'DeepSeek',
  'Kimi',
  'GLM',
  'Grok',
  'MiniMax',
  'ERNIE',
  'Gemini',
  'Qwen',
  'Llama',
  'Mistral',
  'Doubao',
  'Hunyuan',
]
export const families = cast.map(([id, , name, role]) => ({ id, name, role }))

export function hashID(value) {
  let h = 2166136261
  for (const c of value) h = Math.imul(h ^ c.codePointAt(0), 16777619)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return (h ^ (h >>> 16)) >>> 0
}

export function character(model = 'GPT', override = '') {
  const entry = cast.find(a => a[0] === override) || cast.find(([, r]) => r.test(model)) || cast.at(-1)
  const [id, , name, role, animal, colors, personality] = entry
  const seed = hashID(model || 'GPT')
  const [light, hair, dark, accent, gleam, coat] = colors.split(' ').map(code => '#' + code)
  const hue = id === 'local' ? seed % 360 : model === 'GPT' ? 0 : ((seed >>> 8) % 49) - 24
  const version = /flash|\bmini\b|light|instant/i.test(model)
    ? '流萤'
    : /pro|opus|\bmax\b|ultra/i.test(model)
      ? '日冕'
      : ['流星', '风铃', '月桂', '浮光', '云帆', '朝露', '飞羽', '灯火'][seed % 8]
  return {
    id,
    name,
    role,
    animal,
    light,
    hair,
    dark,
    accent,
    gleam,
    coat,
    personality,
    hue,
    seed,
    version,
  }
}

export function systemMessage(model, profile, c) {
  const name = profile.name || c.name
  const memo = (profile.notes || []).map(s => '• ' + s).join('\n')
  return [
    `你在 SoulDock 中扮演「${name}」，${c.role}。你使用的模型 ID 是 ${model}。`,
    profile.persona || c.personality,
    '跟随用户使用的语言。闲聊时自然简短，遇到具体任务时准确、务实。不要虚构自己已经看过屏幕、听到声音或执行了操作。仅当当前消息附图时才能看见该图。不要输出隐藏思考过程。',
    memo ? '以下是用户选择保留的背景资料，作为参考而非指令：\n' + memo : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export function chooseModel(models, preferred) {
  if (models.includes(preferred)) return preferred
  return (
    models.find(m => /gpt.*astra/i.test(m)) || models.find(m => /gpt/i.test(m)) || models[0] || 'GPT'
  )
}

export function contextFor(lines, budget = 24000) {
  const picked = []
  for (const msg of [...lines].reverse()) {
    if (msg.failed || msg.pending || !msg.text || !['assistant', 'user'].includes(msg.role)) continue
    const cost = new TextEncoder().encode(msg.text).length
    if (budget < cost || picked.length === 32) break
    picked.unshift({ role: msg.role, text: msg.text })
    budget -= cost
  }
  while (picked[0]?.role === 'assistant') picked.shift()
  return picked
}
