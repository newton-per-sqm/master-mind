import { chromium } from 'playwright'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { createLobby } from '../server.js'

const { server, sockets } = createLobby()
const browser = await chromium.launch()
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const gm = await browser.newPage()
  const guest = await browser.newPage({ viewport: { width: 360, height: 800 } })
  const frames = []
  for (const page of [gm, guest]) {
    page.on('websocket', socket => socket.on('framesent', ({ payload }) => frames.push(JSON.parse(payload).type)))
    // Simulate an unreachable peer by withholding all remote candidates from
    // both real ICE agents. Neither agent can check a path to the other.
    await page.addInitScript(() => {
      const original = RTCPeerConnection.prototype.setRemoteDescription
      RTCPeerConnection.prototype.setRemoteDescription = function (d) {
        return original.call(this, { type: d.type, sdp: d.sdp.replace(/^a=candidate:.*\r\n/gm, '') })
      }
    })
  }
  await gm.goto('http://127.0.0.1:' + server.address().port)
  await gm.locator('#tableTab').click()
  await gm.locator('#invite').waitFor()
  await guest.goto(await gm.locator('#link').inputValue())
  await guest.locator('#join').click()
  await Promise.all([gm, guest].map(page => page.locator('article[data-state=failed]').waitFor({ timeout: 35000 })))
  assert.deepEqual(frames.sort(), ['answer', 'create', 'join', 'offer'])
  assert.equal(await gm.locator('.accept').isVisible(), false)
  assert.equal(await guest.locator('#throw').isVisible(), false)
  assert.equal(await gm.locator('#feed li').count(), 0)
  assert.ok(await guest.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  console.log('PASS simulated blocked path: no admission, no game messages or fallback, visible failure')
} finally {
  await browser.close()
  for (const socket of sockets.clients) socket.terminate()
  sockets.close()
  server.close()
}
