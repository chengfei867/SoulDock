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
    const option = $('#model-list option[value="' + idx + '"]')
    const name = option.textContent
    if (option.selected) option.closest('.model-family').querySelector('.tile').click()
    else {
      option.selected = true
      option.parentElement.dispatchEvent(new Event('change', { bubbles: true }))
    }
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
      assert($('#actor .art-empty') && $('#connection'), 'missing first run')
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
    } else if (phase === 'connect') {
      fill('[name=base]', input.base)
      fill('[name=key]', input.key)
      if (input.model) fill('[name=manual]', input.model)
      click('#connection [type=submit]')
      await eventually(() => $('#input') || $('.error')?.textContent, 'connection timeout', 40)
      assert($('#input'), 'connection refused')
      assert(!$('input[type=password]'), 'credential form remained on screen')
      act('models')
      const count = $$('.variant option').length
      const model = $$('.tile').find(t => /gpt.*astra/i.test(t.title)) || $$('.tile')[0]
      window.__primary = Number(model.dataset.modelIndex)
      window.__count = count
      model.click()
      await eventually(() => !$('#modal').open, 'initial selection')
      return { summary: String(count) + ' models' }
    } else if (phase === 'groups') {
      act('models')
      const tiles = $$('.model-family')
      const count = $$('.variant option').length
      assert(new Set(tiles.map(el => el.dataset.family)).size === tiles.length, 'duplicate family')
      assert(count === window.__count, 'version lost')

      await wait(430)
      return { summary: tiles.length + ' families, ' + count + ' selectable versions' }
    } else if (phase === 'returnChat') {
      act('close')
    } else if (phase === 'portraits') {
      const seen = new Map()
      for (let i = 0; i < window.__count; i++) {
        const id = await select(i)
        await eventually(() => $('#actor canvas.still-portrait, #actor .art-empty'), 'avatar ' + i)
        const actor = $('#actor').innerHTML + ' ' + $('#actor-note').textContent
        assert(!!$('#actor .art-empty') || !!$('#actor canvas.still-portrait'), 'empty drawing ' + i)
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
    } else if (phase === 'devices') {
      act('settings')
      click('[data-section=audio]')
      await eventually(() => $$('.device-flags button').length >= 3, 'permission summary')
      act('testInput')
      await eventually(() => $('.meter-test small').innerText.includes('有输入'), 'mic level control')
      await wait(250)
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
        await eventually(() => $('#actor canvas.still-portrait, #actor .art-empty'), 'avatar ' + i)
        const actor = $('#actor').innerHTML + ' ' + $('#actor-note').textContent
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
      return { summary: seen.size + ' model selections, ' + seen.size + ' correct answers' }
    } else if (phase === 'vision' || phase === 'assisted') {
      if (phase === 'assisted') {
        act('models')
        const option = $$('.variant option').find(t => t.textContent === input.target)
        assert(option, 'missing target')
        const idx = Number(option.value)
        act('close')
        await select(idx)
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
      act(input.visual ? 'shareCall' : 'call')
      await eventually(() => $('#room .dial-action'), 'call page')
      if (input.visual)
        await eventually(() => $('#room [data-feed=window] img')?.naturalWidth, 'preview')
      if (input.dual) {
        act('liveCamera')
        await eventually(() => $('#room [data-feed=camera] img')?.naturalWidth, 'camera preview')
      }
      act('startCall')
      await eventually(() => $$('.mine').length > count, 'voice transcript timeout', 55)
      assert($$('.mine').at(-1).textContent.includes('天气'), 'incorrect transcription')
      if (input.visual) assert($('.mine .sent-img'), 'missing frame')
      await eventually(() => $$('.theirs').length > count && !$('.ponder'), 'voice model timeout', 110)
      assert(!$('.theirs:last-child .failed'), 'failed call response')
      await eventually(() => $('.recording') && $('.hangup'), 'speech did not finish or re-arm', 90)
      assert($('#room .caption[data-role=assistant]'), 'missing call captions')
      if (input.visual) assert($('.delivered'), 'delivery marker missing')
      await wait(350)
    } else if (phase === 'hangup') {
      click('.dial-action.hangup')
      await eventually(() => !$('#room') && !$('.recording'), 'hangup')
    } else if (phase === 'twoFrames') {
      act('videoCall')
      await eventually(() => $('#room [data-feed=camera] img')?.naturalWidth, 'camera page')
      act('liveScreen')
      await eventually(() => $('#room [data-feed=window] img')?.naturalWidth, 'screen preview')
      act('liveSpeaker')
      fill('#typed-turn', '请分别告诉我左侧屏幕和右侧镜头画面中图形的颜色和形状。简短回答。')
      act('sendTurn')
      await eventually(
        () => $('#room .caption[data-role=assistant]') && $('.delivered'),
        'dual image caption',
        110,
      )
      const answer = $('#room .caption[data-role=assistant]').innerText
      assert(
        /[红紅]/.test(answer) && /[圆圓]/.test(answer) && /[蓝藍]/.test(answer) && /[方正]/.test(answer),
        'expected red circle and blue square',
      )
      await wait(520)
      return { summary: 'red circle, blue square, two sources received' }
    } else if (phase === 'finishPreview') {
      act('liveScreen')
      await eventually(
        () => !$('#sources.paired') && $('*[data-feed=camera] img')?.naturalWidth,
        'screen stop kept camera',
      )
      act('liveCamera')
      await eventually(() => $('#look').hidden, 'both stopped')
      act('leave')
      await eventually(() => !$('#room'), 'close video')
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
