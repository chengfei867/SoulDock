// Local, deterministic API for the native app smoke suite. No external requests.
import http from 'node:http'
import { spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
const models = process.env.TEST_CATALOG
  ? JSON.parse(readFileSync(process.env.TEST_CATALOG))
  : [
      'GPT',
      'Kimi 2',
      'Claude',
      'Grok',
      'DeepSeek',
      'Qwen',
      'MiniMax',
      'ERNIE',
      'GLM',
      'GLM variant',
      'Gemini',
      'Llama',
      'Mistral',
      'Local : Demo',
    ]
const server = http.createServer(async (req, res) => {
  if (req.headers.authorization !== 'Bearer demo-key') {
    res.writeHead(401).end()
    return
  }
  if (req.url === '/v1/models') {
    res
      .writeHead(200, { 'Content-Type': 'application/json' })
      .end(JSON.stringify({ data: models.map(id => ({ id })) }))
    return
  }
  let raw = ''
  for await (const part of req) raw += part
  const payload = JSON.parse(raw)
  if (!models.includes(payload.model)) {
    res.writeHead(404).end()
    return
  }
  const last = payload.messages.at(-1)
  const body = JSON.stringify(last)
  const prompt = payload.system || payload.messages[0].content
  let text = body.includes('7减4') ? '3' : '你好，我是这个窗口里的测试伙伴。'
  if (body.includes('观星暗号')) text = prompt.includes('N47') ? 'N47' : 'missing'
  if (body.includes('image/jpeg')) text = '红色圆形'
  if (body.includes('image/jpeg') && body.includes('右侧镜头')) text = '左侧红色圆形，右侧蓝色方块。'
  if (process.env.SOULDOCK_TEST_GUIDE) {
    const guide = process.env.SOULDOCK_TEST_GUIDE
    const isHelper = payload.model === guide
    if (
      isHelper &&
      (payload.messages.length !== 2 || !body.includes('image/jpeg') || body.includes('最大'))
    ) {
      throw Error('The helper should see only the picture and fixed instructions')
    }
    if (!isHelper && (raw.includes('image/jpeg') || !body.includes('红色圆形'))) {
      throw Error('Expected a description without pixels')
    }
    if (!isHelper) text = '一个红色的大圆形'
  }
  if (process.env.TEST_LONG_REPLY && !body.includes('右侧镜头'))
    text = '你好，我是今天陪你聊天的伙伴。你那边今天的天气怎么样？'
  const messages = req.url === '/v1/messages'
  const chunk = messages
    ? { type: 'content_block_delta', delta: { type: 'text_delta', text } }
    : { choices: [{ delta: { content: text } }] }
  res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8' })
  res.write('data: ' + JSON.stringify(chunk) + '\n\n')
  res.end('data: [DONE]\n\n')
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
try {
  const app = spawn('dist/SoulDockChecks.app/Contents/MacOS/SoulDock', [], {
    stdio: ['pipe', 'inherit', 'inherit'],
    env: {
      ...process.env,
      SOULDOCK_TEST_BASE: 'http://127.0.0.1:' + server.address().port + '/v1',
      SOULDOCK_TEST_ALL: '1',
    },
  })
  app.stdin.end('demo-key\n')
  const [code] = await once(app, 'exit')
  process.exitCode = code ?? 1
} finally {
  server.close()
}
