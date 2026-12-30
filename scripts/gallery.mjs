import { chromium } from 'playwright'
import { character, examples } from '../web/cast.js'
import { portrait } from '../web/portrait.js'

const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {},
)
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 570 }, deviceScaleFactor: 1.5 })
  const models = examples.slice(0, 8)
  await page.setContent(
    `<style>
    *{margin:0;box-sizing:border-box}
    body{display:grid;grid-template-columns:repeat(4,1fr);color:#36334a;background:#fff;font:600 15px system-ui;gap:5px}
    .actor{background:linear-gradient(155deg,#fcfaff,var(--color));height:282px;text-align:center;position:relative;overflow:hidden}
    .actor:before{content:'';position:absolute;inset:48px 36px;border:1px solid #fff;border-radius:100%}
    .actor:after{content:'';position:absolute;inset:0;background:linear-gradient(transparent 68%,#fff7 78%,#ffffffee 95%)}
    svg{display:block;margin:7px auto;width:230px;filter:hue-rotate(var(--hue))}.mouth-open,.smile-eye{opacity:0}
    section{position:absolute;bottom:10px;z-index:2;left:0;right:0;letter-spacing:.3px}
    span{font-size:14px;font-weight:500;opacity:.8}
  </style>` +
      models
        .map(id => {
          const c = character(id)
          return `<div class="actor" style="--color:${c.light}">${portrait(c)}<section>${id} <span> · ${c.name}</span></section></div>`
        })
        .join(''),
  )
  await page.screenshot({ path: 'docs/companions.png' })
} finally {
  await browser.close()
}
