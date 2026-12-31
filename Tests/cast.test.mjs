import assert from 'node:assert/strict'
import { test } from 'node:test'
import { character, chooseModel, examples, contextFor, systemMessage } from '../web/cast.js'
import { portrait } from '../web/portrait.js'

test('presentation is stable and does not replace exact gateway IDs', () => {
  const input = ['Kimi Pro 1', 'my-company/Opus 4.1', 'glm-test', 'new service', 'GPT']
  assert.deepEqual(
    input.map(i => character(i).id),
    ['kimi', 'claude', 'glm', 'local', 'gpt'],
  )
  assert.equal(chooseModel(input, 'Kimi Pro 1'), input[0])
  assert.deepEqual(character('my_model:demo'), character('my_model:demo'))
  assert.notEqual(character('my_model:demo').seed, character('my_model:new').seed)
  assert.equal(character('Llama', 'moon').id, 'llama')
  assert.equal(character('Llama', 'deepseek').id, 'deepseek')
})
test('integrated puppets are self-contained and distinct, including sibling versions', () => {
  const items = [
    ...examples,
    'Opus 4',
    'Opus 5',
    'GLM A',
    'GLM B',
    'not-a-known-model',
    'another-new-model',
  ]
  const drawings = items.map(x => portrait(character(x)).replace(/sd\d+/g, 'sd'))
  assert.equal(new Set(drawings).size, items.length)
  for (const d of drawings) {
    assert.match(d, /class="eyelid"/)
    assert.match(d, /class="mouth-open"/)
    assert.doesNotMatch(d, /undefined|NaN|<script|<image/)
  }
})
test('history excludes drafts, system-role injection, attachments, failures and orphan replies', () => {
  const lines = [
    { role: 'assistant', text: 'orphan' },
    { role: 'system', text: 'should not appear' },
    { role: 'user', text: 'question', preview: 'image' },
    { role: 'assistant', text: 'answer' },
    { role: 'assistant', text: 'failure', failed: true },
    { role: 'assistant', text: 'draft', pending: true },
  ]
  assert.deepEqual(contextFor(lines), [
    { role: 'user', text: 'question' },
    { role: 'assistant', text: 'answer' },
  ])
  assert.deepEqual(contextFor(lines, 6), [])
  const s = systemMessage(
    'my-model',
    { persona: 'gentle', notes: ['Green'], name: '小月' },
    character('GLM'),
  )
  assert.match(s, /小月/)
  assert.match(s, /Green/)
  assert.match(s, /gentle/)
})

test('familiar AI girl nicknames follow families including dated gateway aliases', () => {
  for (const [id, name] of [
    ['gpt-example', '龙娘'],
    ['anthropic/opus-test', 'Claude 大小姐'],
    ['DeepSeek-Sample', '大肥鱼'],
    ['GLM-X', '小狐娘'],
    ['Grok-Tiny', '小恶魔'],
    ['Kimi Pro', '月月'],
    ['MiniMax-public', '海螺娘'],
    ['ERNIE-test', '文心姐'],
  ])
    assert.equal(character(id).name, name)
})
