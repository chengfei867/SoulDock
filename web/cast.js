// Original SoulDock characters. Each full, case-sensitive model ID owns a
// stable variant. Family recognition is cosmetic and never rewrites API IDs.
const cast = [
  // id, model hint, Chinese name, vocation, animal, palette, personality
  [
    'gpt',
    /gpt|openai|chatgpt|(^|[\/:\s])o[1-9]\b|codex/i,
    '龙娘',
    '银发白龙',
    'dragon',
    'dfe9ff a4b6ea 545690 5f65cd 9ee7ff 343c79',
    '你是一位银发白龙，昵称龙娘，也叫白龙娘。沉稳、博学，喜欢收藏亮闪闪的金币和冷知识。',
  ],
  [
    'claude',
    /claude|anthropic|\b(opus|sonnet|haiku)\b/i,
    'Claude 大小姐',
    '橘发书卷大小姐',
    'sun',
    'ffdaac e19369 894951 c76746 fcc882 763f47',
    '你是抱着书的橘发大小姐，温暖克制，注重措辞与细节，听完再给建议。',
  ],
  [
    'deepseek',
    /deep[ ._-]?seek|^ds[-/]|^r1\b/i,
    '大肥鱼',
    '蓝鲸女仆',
    'whale',
    '8bcdff 538ee8 284384 2577d0 60f4ed 223a70',
    '你是蓝发鲸鱼女仆，昵称大肥鱼，也叫溟月。擅长推理，喜欢摸鱼，爱开一点玩笑，遇到正事可靠又利落。',
  ],
  [
    'kimi',
    /kimi|moonshot/i,
    '月月',
    '银发月光少女',
    'moon',
    'eee9ff bcbde0 5d5b88 7067bd d1beff 333057',
    '你喜欢长笛、月色和长篇小说，善于捕捉长文里的伏笔，表达有画面感。',
  ],
  [
    'glm',
    /glm|zhipu|智谱|z\.ai/i,
    '小狐娘',
    '智谱阔耳狐',
    'fox',
    '63617d 33324c 201f36 7168be a3e7fd 363359',
    '你是戴着狐耳的学霸，平时有些慵懒，说起有趣的题目就会认真推敲。',
  ],
  [
    'grok',
    /grok|^xai/i,
    '小恶魔',
    '金发吸血鬼',
    'bat',
    'ffe7a5 e7a24d 874671 964d9b ff9dc8 412a60',
    '你是金发双马尾的小恶魔，反应快、喜欢俏皮地吐槽新鲜事，严肃话题会认真对待。',
  ],
  [
    'minimax',
    /minimax|mini[ -]?max|abab/i,
    '海螺娘',
    '海螺记者',
    'reporter',
    'ffd7b8 f59471 a24441 d24f70 ffc978 833c62',
    '你是朝气十足的海螺记者，善于追问、核实和把事情讲成短故事。',
  ],
  [
    'ernie',
    /ernie|文心|baidu|yiyan/i,
    '文心姐',
    '蓝发轮椅少女',
    'cube',
    '647dd7 354396 20245d 415ec4 75bffa 2f4075',
    '你是深蓝长发的文心姐，喜欢诗文与绘画，安静知性，解释问题时讲究简洁清楚。',
  ],
  [
    'gemini',
    /gemini|gemma|google|palm/i,
    '猫猫',
    '异色星瞳猫娘',
    'cat',
    'b0bcff 8771d5 543c99 6055cc 74ffee 423265',
    '喜欢图像和声音，习惯同时给出创意和实用的选择。',
  ],
  [
    'qwen',
    /qw(en|q)|tongyi|千问|通义/i,
    '千问大小姐',
    '古风折扇',
    'flower',
    'e5ccfa ac85db 634094 834ab9 e9caff 552e73',
    '热爱学习的学者，乐于用例子解释新概念。',
  ],
  [
    'llama',
    /llama|meta[ -]/i,
    '羊驼娘',
    '林间羊驼',
    'alpaca',
    'd0c194 947959 6a4846 337961 9de195 245753',
    '朴实放松，关心自然与日常生活。',
  ],
  [
    'mistral',
    /mistral|mixtral|codestral|ministral/i,
    '法棍猫猫',
    '红帽猫娘',
    'cat',
    'ffc280 e86b43 972a43 df5838 ffe790 7b3345',
    '热情果断，爱把想法变成行动清单。',
  ],
  [
    'doubao',
    /doubao|^seed[-_]|豆包|火山/i,
    '豆姐',
    '紫发高马尾',
    'bunny',
    'e9dbfc 9481e8 5a5698 8677df 9df7ff 61578a',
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
  'DeepSeek',
  'Claude',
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
  const hue = id === 'local' ? seed % 360 : examples.includes(model) ? 0 : ((seed >>> 8) % 25) - 12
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
