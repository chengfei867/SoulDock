// A tiny deterministic observatory sky. Everything stays local.
export function sky(seed) {
  const random = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const stars = Array.from({ length: 105 }, (_, i) => {
    const x = random() * 520,
      y = random() * 520,
      size = 0.4 + random() * 1.3
    if (i % 8)
      return `<circle cx="${x}" cy="${y}" r="${size}" fill="#fff" opacity="${random() * 0.7 + 0.28}"/>`
    return `<path class="twinkle" transform="translate(${x} ${y}) scale(${size * 0.66})" d="M0-8 Q.8-1 7 0 Q1 1 0 8 Q-1 1-7 0 Q-1-1 0-8" style="animation-delay:-${random() * 5}s" fill="#fffbd5"/>`
  }).join('')
  const hills = [0, 1, 2]
    .map(i => {
      let d = 'M0 900'
      for (let x = 0; x < 575; x += 35) {
        d += `L${x} ${533 + i * 56 + Math.sin(x / 86 + i) * 44 + random() * 42}`
      }
      return `<path d="${d}V900Z" fill="${['#9992d1', '#6865ae', '#464581'][i]}" opacity=".55"/>`
    })
    .join('')
  return `<svg class="sky" viewBox="0 0 520 850" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#393e88"/><stop offset=".35" stop-color="#7379ca"/><stop offset=".60" stop-color="#d2b6dd"/><stop offset=".73" stop-color="#f7c8b7"/><stop offset="1" stop-color="#565599"/></linearGradient>
    <linearGradient id="clouds" x2="0" y2="1"><stop stop-color="#ffe4da"/><stop offset="1" stop-color="#a4a2dc"/></linearGradient>
    <linearGradient id="aurora" x2=".5" y2="1"><stop stop-color="#87eaff" stop-opacity="0"/><stop offset=".8" stop-color="#b5efff" stop-opacity=".36"/><stop offset="1" stop-color="#adf8ff" stop-opacity=".05"/></linearGradient>
    <radialGradient id="daystar"><stop stop-color="#ffeed1"/><stop offset=".97" stop-color="#ffdfd0" stop-opacity=".55"/><stop offset="1" stop-color="#ffeed5" stop-opacity=".92"/></radialGradient>
    <g id="castle">
      <path fill="#454782" d="M0 213V92H7V61L15 16 23 61V86H38V104H47V59L54 38 66 10 74 50V95H97V134H108V79L121 0 134 79V165H161V213Z"/>
      <path fill="#ffe6a0" d="M13 65h3v14h-3z M54 91h4v8h-4z M60 91h4v8h-4z M12 146h3v10h-3z M26 121h4v7h-4z M54 142h3v7h-3z M116 101h3v12h-3z M122 101h3v12h-3z M128 101h3v12h-3z"/>
    </g>
  </defs>
  <path fill="url(#dusk)" d="M0 0h520v850H0z"/>
  <path fill="url(#aurora)" d="M-20 54Q65 224 293 170Q415 131 546 180L528 11Q315 -11 242 48Q112 124 0 20Z"/>
  ${stars}
  <path d="M71 256l94-67-82 69zM297 217l193-138-177 134zM433 244l58-42-52 43z" fill="#fff" opacity=".33"/>
  <g fill="none" stroke="#ffefcf" stroke-width="1" opacity=".6">
    <circle cx="259" cy="405" r="204"/><circle cx="259" cy="405" r="212"/>
    <ellipse cx="259" cy="405" rx="324" ry="146" transform="rotate(-46 259 405)"/>
    <ellipse cx="259" cy="405" rx="318" ry="153" transform="rotate(33 259 405)"/>
  </g>
  <circle cx="259" cy="405" r="190" fill="url(#daystar)"/>
  <path fill="url(#clouds)" opacity=".75" d="M0 399 Q58 374 72 417 Q110 408 124 445 Q176 438 223 463 L0 483 M520 367 Q493 356 484 378 Q440 357 420 418 Q390 415 345 454 L520 456 M0 497 Q28 469 44 492 Q58 475 91 519 L0 526"/>
  ${hills}
  <g opacity=".75"><use href="#castle" transform="translate(482 422) scale(-.65 .65)"/><use href="#castle" transform="translate(-53 421) scale(.82 .82)"/></g>
  <path d="M0 565 L47 557 71 573 103 560 121 578 131 575 259 651 331 591 392 571 435 558 462 559 520 516V862H0Z" fill="#5e5b9d"/>
  <path d="M0 610L93 580 212 649 424 620 520 557V853H0" fill="#3d3e7e"/>
  <g fill="#ffe49e">${Array.from({ length: 45 }, () => `<circle cx="${random() * 520}" cy="${605 + random() * 84}" r="${random() * 1.9 + 0.5}"/>`).join('')}</g>
  </svg>`
}
