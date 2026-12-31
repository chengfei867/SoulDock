// Hand-drawn vector puppets. No external textures or network requests.
let serial = 0
const mirror = drawing => drawing + `<g transform="translate(480) scale(-1 1)">${drawing}</g>`
const path = (d, fill, stroke = 'none', width = 2, attrs = '') =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" ${attrs}/>`
const circle = (x, y, r, fill, attrs = '') =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${attrs}/>`
function star(x, y, scale, fill, points = 4) {
  let d = ''
  for (let i = 0; i < points * 2; i++) {
    const a = Math.PI * (i / points - 0.5),
      r = (i % 2 ? 0.35 : 1) * scale
    d += `${i ? 'L' : 'M'}${x + Math.cos(a) * r} ${y + Math.sin(a) * r} `
  }
  return path(d + 'Z', fill)
}

function headdress(c, p) {
  const { dark, gleam, light, hair, coat, animal } = c
  const { silk, metal, night, jewel } = p
  const ring = (y, radius) =>
    `<g transform="rotate(-9 240 ${y})"><ellipse cx="240" cy="${y}" rx="${radius}" ry="17" fill="none" stroke="#fff7d2" stroke-width="7"/><ellipse cx="240" cy="${y}" rx="${radius + 6}" ry="21" fill="none" stroke="#e9ab50" stroke-width="2"/>${star(240 + radius, y, 14, '#fff')}</g>`
  if (c.id === 'deepseek') return bonnet(c, p)
  if (c.id === 'minimax')
    return (
      path('M97 140 C21 90 119 21 238 20 Q338 21 367 121 L329 109 Q230 63 97 140', p.linen, dark, 2) +
      path('M119 134 Q198 56 341 111 L348 130 Q235 98 119 149Z', c.accent, c.dark, 2) +
      path('M239 44 L272 75 Q262 68 254 77 L227 67Z', p.metal, c.dark, 1.5)
    )
  if (c.id === 'ernie')
    return (
      path('M170 102 Q127 169 144 218 Q119 169 170 102Z', '#ff5076') +
      path('M321 123 L342 102 362 116 360 143 338 153 319 142Z', p.jewel, c.coat, 2) +
      path('M321 123L341 132 362 116 M341 132V152', 'none', '#a6f0ff', 2)
    )
  if (animal === 'alpaca')
    return mirror(
      path('M126 172 C72 93 87 33 112 45 C150 67 165 104 175 142Z', silk, dark, 2) +
        path('M126 137 Q100 94 110 68 Q142 98 149 136Z', '#f0a69e'),
    )
  if (c.id === 'glm')
    return mirror(
      path('M128 161 Q85 146 28 78 Q81 54 142 73 Q189 90 194 110Z', night, dark, 3) +
        path('M57 88Q121 78 168 108L119 130 139 111 115 118Z', '#a881a1') +
        path('M80 99L127 105 116 94 164 114 145 135Z', silk, dark),
    )
  switch (animal) {
    case 'dragon':
      return mirror(
        path(
          'M166 152 C93 152 65 103 74 35 Q83 23 89 40 C98 89 132 69 171 114 Q183 137 166 152',
          night,
          dark,
          3,
        ) +
          path('M79 39 Q89 87 162 117 Q141 154 100 114 L117 115 Q76 83 79 39', jewel) +
          path(
            'M92 56 Q77 84 82 93 L97 95 Q91 65 92 56 M116 81 Q95 108 103 119 L113 126 Q106 103 116 81 M141 94 Q119 118 125 137 L136 142 Q127 119 141 94',
            metal,
          ) +
          path('M84 42 Q87 70 113 84', 'none', '#ffffff', 3) +
          path('M153 113 Q143 56 175 38 Q162 84 187 111', jewel, dark, 2) +
          star(150, 109, 15, metal),
      )
    case 'wolf':
    case 'fox':
    case 'cat':
      return mirror(
        path(
          animal === 'cat'
            ? 'M102 193 C94 98 88 60 112 57 Q155 58 202 120Z'
            : 'M108 208 Q83 184 75 109 L85 120 Q75 59 107 24 Q132 79 155 77 L151 66 Q196 87 192 132Z',
          night,
          dark,
          3,
        ) +
          path('M114 182 Q81 104 110 64 L175 135Z', silk) +
          path('M115 151 L111 88 158 135Z', '#f3a4a2') +
          path('M115 173 L103 132 132 151 128 122 154 132 151 153', light) +
          path('M87 108 L100 106 100 117 88 119Z', metal),
      )
    case 'bat':
      return mirror(
        path(
          'M173 145 Q124 154 94 123 L106 121 Q60 89 109 36 Q109 97 143 92 L140 79 Q172 101 173 145',
          night,
          dark,
          3,
        ) +
          path('M97 64 Q86 122 144 120 L132 123 Q142 138 162 135 M95 99 L92 108 122 101 117 95Z', metal),
      )
    case 'bunny':
      return mirror(
        path('M132 139 C17 -8 129 -19 164 120Z', silk, dark) +
          path('M130 106 Q68 12 111 36 Q126 55 146 116Z', '#ec939d'),
      )
    case 'deer':
      return mirror(
        path(
          'M135 144 Q83 110 69 57 M111 123 Q85 50 115 34 M103 94 Q128 86 134 60',
          'none',
          '#795644',
          13,
        ) +
          path(
            'M135 144 Q83 110 69 57 M111 123 Q85 50 115 34 M103 94 Q128 86 134 60',
            'none',
            '#eabb7b',
            6,
          ),
      )
    case 'whale':
      return (
        path(
          'M276 117 C263 45 318 14 369 37 Q343 49 341 72 Q376 69 400 40 Q425 115 335 115 L326 143Z',
          jewel,
          dark,
          3,
        ) +
        path('M285 106 Q282 62 331 45 Q312 64 322 91 Q389 93 400 48 Q410 101 328 112Z', gleam) +
        circle(314, 54, 6, 'white') +
        circle(307, 67, 3, 'white')
      )
    case 'sun':
      return ring(60, 97) + star(129, 71, 15, metal, 7)
    case 'moon':
      return (
        path('M126 137 C51 91 111 11 165 45 C120 47 111 100 161 115Z', metal, '#ae744d') +
        star(157, 76, 19, '#fff6a8') +
        star(183, 53, 8, '#fff')
      )
    case 'flower':
    case 'butterfly':
      return mirror(
        path('M141 143 C-8 136 46 43 122 99 Q105 16 163 69 L190 130Z', jewel, coat) +
          path('M125 111 L66 90 Q87 121 132 125 M157 118 L139 69 Q163 76 168 95', gleam),
      )
    default:
      return star(124, 95, 52, metal, 5) + star(124, 95, 33, gleam, 5)
  }
}

function pin(c, p) {
  const { animal, seed, gleam, light } = c
  const { metal, jewel, night } = p
  let motif = ''
  if (['moon', 'cat'].includes(animal)) {
    motif = path('M-7 -23 A24 24 0 1 0 23 9 Q-9 12 -7 -23Z', metal, '#93608d') + star(7, -6, 10, 'white')
  } else if (['fox', 'flower', 'butterfly', 'sun'].includes(animal)) {
    for (let i = 0; i < 5; i++)
      motif += `<ellipse cy="-14" rx="10" ry="15" fill="${i % 2 ? light : gleam}" stroke="${metal}" stroke-width="2" transform="rotate(${i * 72})"/>`
    motif += circle(0, 0, 10, metal) + circle(0, 0, 6, '#fff9d7')
  } else {
    motif =
      star(0, 0, 32, metal, 4 + (seed % 3)) +
      star(0, 0, 23, night, 4 + (seed % 3)) +
      circle(0, 0, 9, jewel, 'stroke="white" stroke-width="2"')
  }
  // The two rows of gems encode sixteen base-4 digits from the complete ID.
  // The silhouette, metal and highlights still belong to its family.
  const palette = ['#fff6bc', '#a6ffff', '#ffb7dc', '#b5a7fd']
  const pearls = Array.from({ length: 16 }, (_, i) => {
    const n = (seed >>> (2 * i)) & 3
    const a = (i / 8) * Math.PI,
      r = 30 + n * 2
    return circle(
      Math.sin(a) * r,
      Math.cos(a) * r,
      2.4 + n * 0.38,
      palette[n],
      'stroke="' + c.dark + '" stroke-width=".9"',
    )
  }).join('')
  const dropColor = palette[(seed >>> 23) % 4]
  const drop =
    path('M0 18Q-16 45 0 67Q16 45 0 18Z', dropColor, metal, 2) +
    star(0, 43, 7, night, 4 + ((seed >>> 26) % 3))
  return `<g transform="translate(${seed % 2 ? 347 : 133} 170) rotate(${seed % 2 ? 20 : -20})">${path('M-17 3L-43 -3 -37 14 -31 11 -17 17 6 3 40 8 32 -12 22 -20Z', night)}${path('M0 0L26 26 17 26 13 42Z', metal)}${drop}${pearls}${motif}</g>`
}

function eyes(c, p) {
  const { iris } = p
  const ink = '#33283f'
  const eyeShape = 'M146 248 C148 220 188 207 210 240 Q217 271 193 276 Q163 282 146 248Z'
  function eye(right) {
    return `<g ${right ? 'transform="translate(480) scale(-1 1)"' : ''}>
      ${path('M145 213 Q173 193 206 211 Q172 201 145 213Z', c.dark)}
      <g class="eyelid">
        ${path(eyeShape, '#fffafa')}
        <g class="look" style="--sign:${right ? -1 : 1}">
          <ellipse cx="183" cy="248" rx="23" ry="28" fill="${iris}" stroke="${ink}" stroke-width="2"/>
          ${path('M164 251 Q166 269 183 272 Q202 269 202 249 Q198 261 185 262 Q170 262 164 251Z', c.gleam)}
          <ellipse cx="183" cy="242" rx="11.5" ry="18" fill="#28213c"/>
          ${circle(right ? 194 : 172, 235, 7.2, 'white')}
          ${circle(right ? 168 : 198, 246, 3.2, 'white')}
          ${star(182, 264, 5.5, '#fff')}
          ${circle(172, 259, 2.3, '#fffccf')}
        </g>
        ${path('M146 256 Q144 242 135 233 Q139 232 146 235 L140 222 Q147 229 153 227 Q189 201 210 238 Q172 209 146 256Z', ink)}
        ${path('M210 239 Q187 208 149 235', 'none', ink, 3)}
        ${path('M155 265 Q162 274 175 276', 'none', '#b96770', 2)}
      </g>
      ${path('M149 252 Q174 221 206 247', 'none', ink, 6, 'class="smile-eye"')}
    </g>`
  }
  return eye(false) + eye(true)
}

function wings(c, p) {
  const { jewel, silk, metal, night } = p
  if (c.id === 'deepseek')
    return (
      path(
        'M294 559 Q407 552 407 387 C337 359 361 296 349 285 Q415 286 420 346 Q431 290 473 294 Q481 354 437 383 Q458 532 342 577Z',
        night,
        c.dark,
        3,
      ) +
      path(
        'M419 369 Q381 366 366 305 Q374 369 413 383 Q426 495 345 547 Q430 493 430 377 Q467 352 466 310 Q445 371 419 369',
        jewel,
      )
    )
  if (['reporter', 'cube', 'sun', 'flower', 'alpaca'].includes(c.animal)) return ''
  if (['dragon', 'bat'].includes(c.animal)) {
    return mirror(
      path('M159 434 Q104 324 12 310 Q60 394 12 443 Q85 443 116 483 L163 461Z', night, c.dark, 2) +
        path(
          'M144 430 Q81 350 35 332 Q72 393 31 430 Q66 433 86 443 Q86 399 64 372 Q103 407 101 448 L120 464Z',
          jewel,
        ) +
        path(
          'M151 421 Q95 347 35 332 M87 441 Q100 398 53 350 M84 451 Q60 431 14 443',
          'none',
          metal,
          3,
        ) +
        star(21, 313, 9, '#fff'),
    )
  }
  if (['whale', 'moon', 'wolf', 'fox', 'deer'].includes(c.animal)) {
    return mirror(
      path(
        'M170 585 Q-12 524 53 424 Q60 471 119 460 Q-1 380 84 351 Q74 389 164 431Z',
        jewel,
        c.dark,
        2,
      ) + path('M138 527 Q45 518 58 463 Q110 497 140 475 L125 493 151 509', silk),
    )
  }
  return mirror(
    path(
      'M170 482 Q79 497 53 437 L66 437 Q26 402 26 359 L47 376 Q12 333 23 293 Q76 357 138 346 Q158 375 170 482',
      silk,
      c.dark,
    ) + path('M38 353 Q83 409 114 402 Q61 404 38 353 M54 406 Q95 440 110 427 Q76 447 54 406', jewel),
  )
}

function fringe(c, p) {
  const { silk, shade, metal, night } = p
  const { dark, light, seed, animal } = c
  const crown = path(
    'M103 233 C77 130 138 69 228 70 C342 56 385 148 373 240 Q350 172 241 162 Q154 160 103 233',
    silk,
    dark,
    2,
  )
  const shine = path(
    'M118 166 Q118 132 167 113 Q146 122 141 151 L156 144 Q149 153 146 158 M160 153 L172 129 173 147 182 143 178 152 M330 145 Q315 115 270 97 Q330 107 349 152 L331 141 340 151Z',
    'white',
    'none',
    1,
    'opacity=".63"',
  )
  if (['wolf', 'fox', 'moon', 'flower'].includes(animal)) {
    return (
      crown +
      mirror(
        path(
          'M241 94 Q156 86 112 198 L129 230 153 193 145 215 Q174 211 189 195 L178 211 210 208 224 166 228 209 241 208',
          silk,
          dark,
        ) + path('M240 120 L232 209 225 168 Q197 192 179 200 Q205 147 240 120', shade),
      ) +
      path('M234 92 L248 96 244 205 235 205', silk) +
      shine +
      path('M177 112 Q206 67 282 86', 'none', metal, 3)
    )
  }
  const sweep = seed % 3
  return (
    crown +
    path(
      'M123 164 Q94 203 124 246 Q153 215 168 182 L161 222 Q211 202 230 158 Q220 212 251 239 Q284 197 270 154 Q306 218 346 219 L344 197 Q359 225 367 241 Q390 153 319 103 Q195 49 123 164',
      silk,
      dark,
      2,
    ) +
    path(
      'M117 195 Q142 167 199 111 Q186 160 132 212 L139 194 M180 195 Q209 185 234 137 Q218 184 173 211 M242 230 L249 159 254 213 Q272 193 266 162 Q284 205 251 238 M292 150 Q315 201 342 204 Q320 169 321 145 L310 176',
      shade,
    ) +
    path(
      'M247 95 Q190 116 178 183 M244 96 Q209 148 200 166 M260 105 Q283 146 309 176 M160 147 L161 163',
      'none',
      dark,
      1.4,
      'opacity=".38"',
    ) +
    (sweep === 1
      ? path('M252 100 Q279 176 220 219 L235 195 Q207 206 196 198 Q233 180 252 100', silk, dark, 1.4)
      : '') +
    (sweep === 2
      ? path('M250 107 Q278 159 296 177 L285 176 296 202 Q243 176 250 107', silk, dark, 1.4)
      : '') +
    shine +
    path('M224 73 C204 15 293 14 296 45 Q253 13 240 76', silk, dark) +
    (c.id === 'gpt' ? path('M183 94 Q252 51 320 111 Q272 73 183 94', '#fff') : '') +
    (animal === 'bat' ? path('M119 127 Q231 51 360 150 L348 130 Q243 35 133 109Z', night) : '') +
    star(310, 130, 6, light)
  )
}

function face(c, p) {
  const { skin, blush, metal, jewel, silk, shade } = p
  const { dark, coat, seed } = c
  const ears = ['fox', 'dragon', 'moon', 'bat', 'butterfly', 'star'].includes(c.animal)
  const bob = ['reporter', 'bunny'].includes(c.animal) || (c.animal !== 'whale' && seed % 5 === 3)
  const strand = bob
    ? 'M140 163 Q122 207 151 309 L135 299 Q143 336 173 342 Q112 359 91 296 L89 323 C54 237 96 157 120 131'
    : 'M140 162 C122 229 155 273 139 342 Q115 397 180 454 Q113 444 97 394 Q60 342 99 255 Q68 188 119 130'
  return `
    ${mirror(path(ears ? 'M142 261 Q119 250 81 231 Q99 296 142 288Z' : 'M130 247 C87 213 85 294 139 289', skin, '#ae6165', 2.2))}
    ${path('M120 217 Q122 117 239 115 Q364 119 360 236 C357 295 286 335 240 345 C180 334 122 296 120 247Z', skin, '#986068', 2.3)}
    ${mirror(
      `<ellipse cx="159" cy="280" rx="39" ry="20" fill="${blush}"/>` +
        path('M147 277 L142 285 M155 278 L151 286 M163 280 L160 285', 'none', '#ea9792', 2),
    )}
    ${eyes(c, p)}
    ${path('M237 278 L240 281 243 279', 'none', '#c88680', 1.7)}
    <g class="mouth">${path('M224 299 Q240 308 256 298 Q241 312 224 299Z', '#963d53', '#963d53', 1.6)}</g>
    <g class="mouth-open">${path('M223 299 Q240 302 257 299 Q242 335 223 299Z', '#913755', '#844254', 2)}
       ${path('M230 307 Q240 301 250 307 Q241 322 230 307Z', '#ff9f9c')}</g>
    ${path('M235 311 L244 311', 'none', '#fff', 2)}
    ${mirror(`<g class="lock">${path(strand, silk, dark, 2.5)}
      ${path(
        bob
          ? 'M103 185 C119 223 92 296 133 331 Q80 305 103 185'
          : 'M110 214 Q124 258 112 323 Q79 395 157 444 C52 404 112 292 110 214',
        shade,
      )}
      ${path(bob ? 'M101 217 Q92 267 125 315' : 'M117 206 C143 294 86 387 148 423', 'none', '#fff', 2.5, 'opacity=".55"')}
      ${path('M128 246 L128 301', 'none', metal, 2)}
      ${circle(128, 282, 5, metal)}${path('M128 291 L136 305 128 322 120 305Z', jewel, metal)}
    </g>`)}
    ${fringe(c, p)}
    ${headdress(c, p)}
    ${pin(c, p)}
    ${seed % 3 !== 0 ? path('M306 195 L343 172 M310 200 L347 177', 'none', coat, 3) : ''}
    ${star(343, 175, 6, metal)}
  `
}

function attire(c, p) {
  const { skin, metal, night, jewel, linen, silk } = p
  const { dark, coat, light, gleam, seed, animal } = c
  const ribbon = (seed >>> 12) % 2 === 0
  const pale = ['dragon', 'flower', 'sun', 'reporter', 'cube'].includes(animal)
  const jacket = pale ? linen : night
  const trim = pale ? night : linen
  return `
    ${path('M216 308 L264 308 269 345 310 370 231 443 181 367 211 346Z', skin, '#9a6471')}
    ${path('M215 331 Q240 345 264 331 L264 346 Q243 363 214 342', '#f3b2ae')}
    ${path('M145 399 Q145 368 206 345 L240 361 274 345 Q335 368 335 399 L313 526 Q352 548 377 605 Q240 665 103 605 Q121 544 165 526Z', jacket, coat, 3)}
    ${mirror(
      path(
        'M175 510 L136 559 Q73 555 70 498 Q89 456 109 392 Q111 364 180 354 L184 418 157 476Z',
        jacket,
        coat,
        3,
      ) +
        path(
          'M121 405 Q131 440 115 489 Q103 521 141 544 Q85 533 94 494 L119 432',
          pale ? '#afbadd' : c.dark,
        ) +
        path('M80 467 L148 496 140 522 75 491Z', trim, coat, 2) +
        path('M80 478 L141 505', 'none', metal, 4) +
        path('M113 390 Q129 360 198 352 L216 397 Q161 404 115 431 L131 406 95 417Z', trim, coat) +
        path('M107 410 Q151 383 195 378 M133 417 L187 393', 'none', metal, 3) +
        star(152, 390, 12, metal) +
        path('M146 421 Q180 413 196 463 L187 512 158 501 Q189 445 146 421Z', pale ? '#c7d0ef' : c.dark) +
        path('M171 535 L147 609 184 620 205 537Z', trim, coat) +
        path('M168 564 L155 610', 'none', metal, 2),
    )}
    ${path('M178 357 L240 372 301 357 276 423 241 501 202 420Z', trim, coat)}
    ${mirror(
      path('M178 346 Q185 338 204 336 L240 364 211 396 189 364Z', linen, dark) +
        path('M189 350 L207 350 218 362', 'none', metal, 3),
    )}
    ${path('M164 504 Q247 530 316 504 V534 Q239 557 164 534Z', night, coat)}
    ${path('M165 511 Q247 537 315 511 M165 528 Q247 552 315 528', 'none', metal, 3)}
    ${star(240, 529, 18, metal, 6)}${circle(240, 529, 8, jewel)}
    ${[457, 478, 497].map(y => circle(240, y, 4, metal)).join('')}
    ${
      ribbon
        ? mirror(
            path('M237 383 Q200 414 194 458 L208 448 221 463 243 391Z', jewel, coat) +
              path('M239 382 Q185 349 178 380 L182 419 Q209 413 238 389Z', night, metal, 2.5) +
              path('M194 386 L222 387 199 396', light),
          )
        : mirror(
            path('M124 391 Q150 447 240 379 M129 399 Q165 468 240 385', 'none', metal, 2) +
              circle(170, 428, 6, metal) +
              star(175, 443, 8, gleam),
          )
    }
    ${path('M240 355 L264 383 240 416 216 383Z', metal, '#9a613d')}
    ${path('M240 363 L257 383 240 406 223 383Z', jewel, coat)}
    ${path('M240 367 L233 384 240 398 227 383Z', gleam)}
    ${star(244, 376, 6, 'white')}
    ${mirror(
      path('M154 464 C155 490 110 552 51 528 Q68 562 128 555 L105 574 Q203 563 176 452Z', silk, dark) +
        path('M167 488 Q151 537 104 541 Q143 548 167 520', 'none', light, 5),
    )}
  `
}

export function portrait(c, crop = false) {
  const uid = 'sd' + ++serial
  const { light, hair, dark, accent, gleam, coat, seed } = c
  const colors = {
    silk: ['#fffefa', light, light, hair],
    shade: [light, hair, dark],
    night: [dark, coat, '#202139'],
    metal: ['#fff9bc', '#ffdc8c', '#bd763c', '#ffdc89'],
    jewel: [coat, accent, gleam],
    iris: ['#1c1e37', accent, gleam],
    linen: ['#ffffff', '#f6f9ff', '#ced8f2'],
    skin: ['#ffd8be', '#fff4e6', '#ffe9df', '#ffdfcf'],
    blush: ['#fb97848a', '#ff8b8900'],
  }
  const defs = Object.entries(colors)
    .map(([id, values]) => {
      const tag = id === 'blush' ? 'radialGradient' : 'linearGradient'
      return `<${tag} id="${uid}${id}" x1="0" x2="0" y1="0" y2="1">${values.map((v, i) => `<stop offset="${i / (values.length - 1)}" stop-color="${v}"/>`).join('')}</${tag}>`
    })
    .join('')
  const p = Object.fromEntries(Object.keys(colors).map(k => [k, `url(#${uid}${k})`]))
  const tails = (seed & 16) !== 0 || c.animal === 'dragon' || c.animal === 'bat'
  return `<svg class="puppet" viewBox="${crop ? '32 17 416 403' : '0 0 480 641'}" fill="none" stroke-linejoin="round" stroke-linecap="round" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="--hue:${c.hue}deg; --nod:${((seed % 9) - 4) * 0.66}deg">
    <defs>${defs}</defs>
    <g class="breath">
      <g class="tail">${mirror(
        path(
          'M258 82 Q80 51 91 283 C101 359 34 416 124 546 Q108 489 137 468 Q142 574 212 602 L210 521 255 480Z',
          p.shade,
          dark,
          2,
        ) +
          (tails
            ? path(
                'M119 155 C20 191 91 362 38 421 Q42 510 108 501 Q67 487 74 460 Q98 426 115 350Z',
                p.silk,
                dark,
                2,
              )
            : ''),
      )}</g>
      <g class="wing">${wings(c, p)}</g>
      ${attire(c, p)}${emblems(c, p)}${hands(c, p)}${equipment(c, p)}
      <g class="head">${face(c, p)}</g>
    </g>
  </svg>`
}

function hands(c, p) {
  const { jewel, metal, night, linen } = p
  const { seed, gleam, coat } = c
  const crystal = seed % 4
  return `<g>
    ${mirror(
      path(
        'M124 472 Q98 475 86 504 Q89 544 147 545 Q169 543 208 502 L188 469 Q158 482 124 472Z',
        linen,
        coat,
        2.2,
      ) +
        path('M92 512 Q128 544 175 511 L162 528 Q129 551 92 512Z', c.light) +
        path('M177 472 L189 467 213 508 192 524 182 506 164 477Z', night, coat) +
        path('M172 477L194 515 M183 474L201 506', 'none', metal, 3) +
        path(
          'M188 463 Q189 442 198 443 Q203 444 200 458 L219 472 L238 477 Q242 484 231 487 L211 491 201 490Z',
          '#ffdfd0',
          '#a56469',
          2.2,
        ) +
        path('M217 479 L232 483 M205 472 L222 478', 'none', '#d68d85', 1.3) +
        star(187, 493, 8, metal, 5),
    )}
    <g class="relic">${circle(240, 456, 32, '#fff9df', 'opacity=".55"')}
      ${
        crystal === 0
          ? `<circle cx="240" cy="454" r="24" fill="${jewel}" stroke="${metal}" stroke-width="3"/><ellipse cx="240" cy="454" rx="36" ry="8" fill="none" stroke="${metal}" stroke-width="4" transform="rotate(-20 240 454)"/>`
          : star(240, 454, 33, metal, 4 + crystal) + star(240, 454, 25, jewel, 4 + crystal)
      }
      ${star(233, 447, 9, 'white')}${star(270, 426, 7, gleam)}${star(204, 454, 6, '#fff')}
    </g>
  </g>`
}

// Family emblems for the built-in vector set. These are drawn from primitives.
function bonnet(c, p) {
  const ribbon = 'M97 148 Q117 23 240 25 Q363 23 383 148 L355 158 Q329 76 240 83 Q151 76 125 158Z'
  const frill = Array.from({ length: 13 }, (_, i) => {
    const angle = (i - 6) * 12.5,
      a = (angle * Math.PI) / 180
    const x = 240 + 131 * Math.sin(a),
      y = 169 - 110 * Math.cos(a)
    return `<g transform="translate(${x} ${y}) rotate(${angle})">${path('M-15 10 L-20 -9 Q-24 -24 -11 -26 Q-8 -38 0 -30 Q14 -37 18 -24 Q27 -15 15 9Z', p.linen, c.dark, 1.55)}
      ${path('M-6 -12 L-1 8 4 -14', 'none', '#bcc5eb', 1.6)}</g>`
  }).join('')
  return (
    path(ribbon, c.coat, c.dark) +
    frill +
    path(
      'M109 140 Q137 46 240 56 Q347 48 371 140 L366 148 Q322 67 240 75 Q151 65 114 148Z',
      p.night,
      c.dark,
      2,
    ) +
    star(240, 63, 11, p.metal, 4)
  )
}

function emblems(c, p) {
  if (c.id === 'deepseek') {
    return (
      path(
        'M178 522 Q239 530 302 522 L345 603 Q328 616 301 612 Q281 631 255 620 Q240 639 222 620 Q197 627 178 614 Q161 622 135 603Z',
        p.linen,
        c.dark,
        2,
      ) +
      path('M147 594 Q238 626 333 594', 'none', '#97a9cf', 3) +
      path(
        'M212 552 Q247 578 266 551 Q283 531 291 544 Q272 543 281 559 L264 574 Q232 595 212 552',
        c.coat,
      )
    )
  }
  if (c.id === 'ernie')
    return mirror(
      `<ellipse cx="91" cy="508" rx="44" ry="99" fill="none" stroke="${c.coat}" stroke-width="17"/><ellipse cx="91" cy="508" rx="44" ry="99" fill="none" stroke="#a9b6d6" stroke-width="6"/>` +
        path('M52 464 L116 556 M50 525 L106 453 M91 411 L91 606', 'none', c.hair, 3) +
        circle(91, 505, 10, p.metal),
    )
  return ''
}

function equipment(c, p) {
  if (c.id === 'claude' || c.id === 'glm') {
    return `<g transform="translate(240 450) rotate(-8)">${path('M-49 -44 L30 -44 Q44 -44 44 -30 L44 52 -49 52Z', p.night, '#322548', 3)}
      ${path('M-44 -42 L-44 -53 43 -53 33 -42Z', p.linen, c.dark)}
      ${path('M-37 -40V49 M-27 -32H33V40H-27Z', 'none', p.metal, 2)}
      ${star(3, 0, 19, p.metal, c.id === 'glm' ? 4 : 8)}${circle(3, 0, 6, p.jewel)}${path('M13 -54 H23 V-28 L17 -35 13 -28Z', c.accent)}</g>`
  }
  if (c.id === 'minimax') {
    return `<g transform="translate(238 455) rotate(26)">${path('M-16 -3H16L10 58H-10Z', p.night, c.dark)}
      ${circle(0, -25, 25, '#414052', 'stroke="#282336" stroke-width="3"')}
      ${path('M-24 -26H24 M-19 -36H19 M-20 -16H20 M-7 -48V-3 M5 -48V-3', 'none', '#858297', 2)}
      <rect x="-25" y="-8" width="50" height="34" rx="5" fill="#fff" stroke="${c.coat}" stroke-width="2"/>
      ${path('M-14 11 Q-8 -13 0 9 T16 7', 'none', c.accent, 5)}</g>`
  }
  if (c.id === 'kimi')
    return `<g transform="translate(240 463) rotate(-20)">
    ${path('M-136 -6H131V7H-136Z', p.linen, c.coat, 2)}
    ${Array.from({ length: 12 }, (_, i) => circle(-110 + i * 18, 0, 4, c.dark)).join('')}
    ${path('M-123 -9V10 M107 -9V10 M118 -9V10', 'none', p.metal, 5)}</g>`
  if (c.id === 'qwen')
    return `<g transform="translate(240 488)">${path('M-77 -29 Q0 -143 77 -29 L0 20Z', p.silk, c.coat, 2)}
    ${Array.from({ length: 9 }, (_, i) => `<path d="M0 18V-79" stroke="${c.dark}" stroke-width="2.6" transform="rotate(${(i - 4) * 14.5} 0 18)"/>`).join('')}
    ${circle(0, 18, 6, p.metal)}</g>`
  return ''
}
