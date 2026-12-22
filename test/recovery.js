import { strict as assert } from 'node:assert'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { createLobby } from '../server.js'

const { server, sockets } = createLobby()
const browser = await chromium.launch()
try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const gm = await browser.newPage()
  const guest = await browser.newPage()
  // Keep the real data channel but simulate transient native state notifications.
  await gm.addInitScript(() => {
    const Native = window.RTCPeerConnection
    window.RTCPeerConnection = class extends Native {
      constructor(...args) {
        super(...args)
        window.setPeerState = state => {
          Object.defineProperty(this, 'connectionState', { configurable: true, value: state })
          this.dispatchEvent(new Event('connectionstatechange'))
        }
      }
    }
  })
  await guest.addInitScript(() => {
    const send = RTCDataChannel.prototype.send
    RTCDataChannel.prototype.send = function (data) {
      if (JSON.parse(data).type === 'result') {
        window.deliverLate = () => send.call(this, data)
        return
      }
      send.call(this, data)
    }
  })
  await gm.goto('http://127.0.0.1:' + server.address().port)
  await gm.locator('#tableTab').click()
  await gm.locator('#invite').waitFor()
  await guest.goto(await gm.locator('#link').inputValue())
  await guest.locator('#join').click()
  await gm.locator('.accept').click()
  await guest.locator('#throw').waitFor()
  await gm.evaluate(() => window.setPeerState('disconnected'))
  await gm.locator('article[data-state=recovering]').waitFor()
  assert.ok(await gm.locator('#roll').isDisabled())
  await gm.evaluate(() => window.setPeerState('connected'))
  await gm.locator('article[data-state=connected]').waitFor()
  await gm.locator('#roll').click()
  await gm.getByText('No test reply yet.', { exact: false }).waitFor({ timeout: 15000 })
  await guest.evaluate(() => window.deliverLate())
  await guest.locator('#throw').click()
  await gm.locator('#feed li').waitFor()
  assert.equal(await gm.locator('article[data-state=connected]').count(), 1)
  console.log('PASS temporary interruption, late reply and subsequent roll on the original channel')
} finally {
  await browser.close()
  for (const ws of sockets.clients) ws.terminate()
  sockets.close()
  server.close()
}
