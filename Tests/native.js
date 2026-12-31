// This body is invoked only in the dedicated test build of the real macOS app.
return await (async () => {
  const $ = s => document.querySelector(s)
  const $$ = s => [...document.querySelectorAll(s)]
  const wait = ms => new Promise(r => setTimeout(r, ms))
  const assert = (ok, msg) => {
    if (!ok) throw Error(msg)
  }
  const eventually = async (predicate, reason, seconds = 12) => {
    const until = Date.now() + 1000 * seconds
    while (Date.now() < until) {
      if (predicate()) return
      await wait(80)
    }
    throw Error(reason)
  }
  const click = selector => {
    const target = $(selector)
    assert(target && !target.disabled, 'cannot click ' + selector)
    target.click()
  }
  const act = name => click('[data-action="' + name + '"]')
  const fill = (selector, text) => {
    const el = $(selector)
    el.value = text
    el.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const select = async idx => {
    act('models')
    const tile = $('#model-list [data-model-index="' + idx + '"]')
    const name = tile.title
    tile.click()
    await eventually(
      () =>
        !$('#modal').open &&
        ($('#current strong')?.textContent === name ||
          $('#actor-note')?.textContent.split('　')[0] === name),
      'selection ' + idx,
    )
    return name
  }
  const send = async (text, expected) => {
    const count = $$('.theirs').length
    fill('#input', text)
    act('send')
    await eventually(() => $$('.theirs').length > count && !$('.ponder'), 'no response', 110)
    const bubble = $$('.theirs .bubble').at(-1)
    if (bubble.classList.contains('failed'))
      throw Error('provider: ' + bubble.textContent.trim().slice(0, 95))
    assert(
      bubble.textContent.trim() && (!expected || expected.test(bubble.textContent)),
      'unexpected response',
    )
    return bubble.textContent
  }
  try {
    if (phase === 'preview') {
      assert($('.puppet') && $('#connection'), 'missing first run')
      act('models')
      assert($$('.tile').length >= 10, 'preview roster')
      fill('#search', 'DeepSeek')
      assert($$('.tile').length === 1, 'filter')
      $('#model-list button').click()
      await eventually(
        () => !$('#modal').open && $('#actor-note').textContent.includes('DeepSeek'),
        'preview selection',
      )
    } else if (phase === 'reloadPack') {
      await window.receive({ type: 'refreshPack' })
    } else if (phase === 'personal') {
      act('collection')
      act('community')
      await eventually(() => $('#actor canvas.still-portrait'), 'no personal art', 50)
      await select(0)
      await eventually(
        () => $('#actor canvas.still-portrait') && $('.title h1').textContent === '龙娘',
        'GPT artwork',
      )
      await wait(500)
    } else if (phase === 'whale') {
      await select(1)
      await eventually(
        () => $('#actor canvas.still-portrait') && $('.title h1').textContent === '大肥鱼',
        'DeepSeek artwork',
      )
      await wait(500)
    } else if (phase === 'family') {
      act('models')
      await eventually(() => $$('.tile .photo-thumb img').length === 12, '12 personal portraits')
      await wait(600)
    } else if (phase === 'builtIn') {
      act('close')
      act('collection')
      act('vectors')
      await eventually(() => $('#actor .puppet') && !$('#modal').open, 'back to vectors')
    } else if (phase === 'communityAgain') {
      act('collection')
      act('community')
      await eventually(() => $('#actor canvas.still-portrait') && !$('#modal').open, 'back to personal')
    } else if (phase === 'connect') {
      fill('[name=base]', input.base)
      fill('[name=key]', input.key)
      if (input.model) fill('[name=manual]', input.model)
      click('#connection [type=submit]')
      await eventually(() => $('#input') || $('.error')?.textContent, 'connection timeout', 40)
      assert($('#input'), 'connection refused')
      assert(!$('input[type=password]'), 'credential form remained on screen')
      act('models')
      const count = $$('.tile').length
      const model = $$('.tile').find(t => /gpt.*astra/i.test(t.title)) || $$('.tile')[0]
      window.__primary = Number(model.dataset.modelIndex)
      window.__count = count
      model.click()
      await eventually(() => !$('#modal').open, 'initial selection')
      return { summary: String(count) + ' models' }
    } else if (phase === 'portraits') {
      const seen = new Map()
      for (let i = 0; i < window.__count; i++) {
        const id = await select(i)
        await eventually(() => $('#actor canvas.still-portrait, #actor svg.puppet'), 'avatar ' + i)
        const actor = $('#actor').innerHTML.replaceAll(/sd\d+/g, 'sd')
        assert(actor.length > 10000 || !!$('#actor canvas.still-portrait'), 'empty drawing ' + i)
        if (input.withArt && /gpt|deepseek|claude|opus|kimi|glm|grok|minimax|ernie/i.test(id)) {
          const image = $('#actor canvas.still-portrait')
          assert(image && image.height >= 600, 'missing personal drawing #' + i)
          if (/gpt/i.test(id))
            assert(image.getAttribute('aria-label').includes('龙娘'), 'GPT must be dragon')
          if (/deepseek/i.test(id))
            assert(image.getAttribute('aria-label').includes('大肥鱼'), 'DeepSeek must be whale')
        }
        assert(
          !seen.has(actor),
          'overlap #' +
            i +
            ' & #' +
            seen.get(actor) +
            ' length ' +
            actor.length +
            ' pearls ' +
            actor.includes('#a6ffff'),
        )
        seen.set(actor, i)
      }
      await select(window.__primary)
      return { summary: seen.size + ' distinct after window selection' }
    } else if (phase === 'chat') {
      await send('请告诉我你的名字，再用一句话问我一个关于星空的问题。')
      assert($('.theirs .prose').innerText.length > 4, 'empty chat')
      await wait(600)
    } else if (phase === 'memory') {
      act('notes')
      fill('#note textarea', '我的观星暗号是 N47。')
      click('#note .primary')
      assert($('.note-item'), 'note not added')
      act('close')
      act('new')
      await eventually(() => $('.welcome'), 'new thread')
      await send('我保存的观星暗号是什么？只回答暗号。', /N47/i)
      act('history')
      assert($$('.history-item').length >= 2, 'missing history')
      act('close')
    } else if (phase === 'pet') {
      act('pet')
      await wait(550)
    } else if (phase === 'isolation') {
      if (window.__count > 1) {
        await select((window.__primary + 1) % window.__count)
        assert(!$('.msg'), 'model history leaked')
        act('notes')
        assert(!$('.note-item'), 'memory leaked')
        act('close')
      }
      await select(window.__primary)
      assert($('.theirs')?.innerText.includes('N47'), 'failed to reload history')
      act('notes')
      assert($('.note-item')?.innerText.includes('N47'), 'failed to reload memory')
      click('[data-forget]')
      await eventually(() => !$('.note-item'), 'failed to delete note')
      act('close')
      await select(window.__primary)
      act('notes')
      assert(!$('.note-item'), 'note reappeared after reload')
      act('close')
    } else if (phase === 'catalog') {
      const seen = new Set(),
        failures = []
      for (let i = 0; i < window.__count; i++) {
        await select(i)
        await eventually(() => $('#actor canvas.still-portrait, #actor svg.puppet'), 'avatar ' + i)
        const actor = $('#actor').innerHTML.replaceAll(/sd\d+/g, 'sd')
        assert(!seen.has(actor), 'duplicate illustration #' + i)
        seen.add(actor)
        try {
          await send('只回复一个数字，7减4等于几？', /3|三/)
        } catch (err) {
          failures.push('#' + i + ' ' + err.message)
        }
      }
      await select(window.__primary)
      assert(!failures.length, failures.join(' / '))
      return { summary: seen.size + ' unique portraits, ' + seen.size + ' correct answers' }
    } else if (phase === 'vision' || phase === 'assisted') {
      if (phase === 'assisted') {
        act('models')
        const tile = $$('.tile').find(t => t.title === input.target)
        assert(tile, 'missing target')
        tile.click()
        await eventually(
          () => !$('#modal').open && $('#current strong').textContent === input.target,
          'target',
        )
        act('personalize')
        const field = $('[name=vision]')
        field.value = input.guide
        assert(field.value === input.guide, 'assistant not in catalog')
        click('#personalize .primary')
        await eventually(() => !$('#modal').open, 'save guide')
      }
      const data = await (await fetchImage(input.image)).arrayBuffer()
      const dt = new DataTransfer()
      dt.items.add(new File([data], 'test.jpg', { type: 'image/jpeg' }))
      const evt = new Event('paste', { bubbles: true, cancelable: true })
      Object.defineProperty(evt, 'clipboardData', { value: dt })
      $('#input').dispatchEvent(evt)
      await eventually(() => $('#attachment img'), 'preview')
      if (phase === 'assisted')
        assert($('#attachment').innerText.includes(input.guide), 'missing consent label')
      await send('请只回答这张图片中最大的几何图形的颜色和形状。', /[红紅].{0,10}[圆圓]|red circle/i)
      if (phase === 'assisted') return { summary: input.target + ' via ' + input.guide }
    } else if (phase === 'call') {
      const count = $$('.theirs').length
      act('call')
      if (input.visual) {
        click('[data-source=window]')
        await eventually(() => $('#frame-preview img') !== null, 'visual preview')
      }
      act('startCall')
      await eventually(() => $$('.mine').length > count, 'voice transcript timeout', 45)
      assert($$('.mine').at(-1).textContent.includes('天气'), 'incorrect transcription')
      if (input.visual) assert($('.mine .sent-img'), 'missing frame')
      await eventually(() => $$('.theirs').length > count && !$('.ponder'), 'voice model timeout', 110)
      assert(!$('.theirs:last-child .failed'), 'failed call response')
      await eventually(() => $('.recording') && $('.hangup'), 'speech did not finish or re-arm', 60)
      act('call')
      await eventually(() => !$('.hangup') && !$('.recording'), 'hangup')
    } else if (phase === 'disconnect') {
      act('settings')
      act('disconnect')
      act('forgetKey')
      await eventually(() => $('.intro #connection'), 'disconnect')
      assert(!$('[name=key]').value && !$('[name=base]').value, 'disconnect cleanup')
    }
    return { summary: '' }
  } catch (error) {
    return { error: String(error.message).replace(/sk-[\w-]+/g, '***') }
  }
  function fetchImage(image) {
    return new Blob([Uint8Array.from(atob(image), c => c.charCodeAt(0))], { type: 'image/jpeg' })
  }
})()
