import assert from 'node:assert/strict'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { createLobby } from '../server.js'
import { adb, find, prepare, screen, tap, toggleShare } from './device.js'
import { discovery } from '../discovery.js'

const sheets = process.argv.includes('--sheet')
const android = sheets || process.argv.includes('--android')
const host = process.env.TEST_HOST || '127.0.0.1'
if (android && !process.env.TEST_HOST)
  throw Error('Set TEST_HOST to the test machine’s LAN IPv4 address so both devices can use the same link.')
let fixture = android && process.env.STUN_URL === undefined ? await discovery(host) : null
const { server, sockets } = createLobby({ stun: fixture?.url || process.env.STUN_URL })
const browsers = []
const errors = []
let gm, guest
async function browserPage() {
  const browser = await chromium.launch()
  browsers.push(browser)
  const page = await browser.newPage()
  if (process.env.TEST_TRACE) page.on('websocket', socket => {
    for (const phase of ['framesent', 'framereceived']) socket.on(phase, ({payload}) => {
      const {type, sdp} = JSON.parse(payload)
      const candidates = sdp?.split('\r\n').filter(l => l.startsWith('a=candidate:')).map(l => {
        const parts = l.split(' ')
        return [parts[2], parts[4].endsWith('.local') ? 'mDNS' : 'address', parts[7]].join('/')
      })
      console.log(phase, type, candidates || '')
    })
  })
  page.on('pageerror', err => { errors.push(err.message); console.error(err.message) })
  return page
}

try {
  server.listen(0, host)
  await once(server, 'listening')
  gm = await browserPage()
  guest = await browserPage()
  await gm.goto('http://' + host + ':' + server.address().port)
  await gm.locator('#tableTab').click()
  await gm.locator('#invite').waitFor()
  const invitation = await gm.locator('#link').inputValue()
  await guest.goto(invitation)
  await guest.locator('#name').fill('Mara')
  if (android) await prepare(invitation, sheets)
  if (android) await tap(/^(Join table|Tisch beitreten)$/)
  await guest.locator('#join').click()
  const expected = android ? 2 : 1
  await gm.waitForFunction(n => document.querySelectorAll('article[data-client]').length === n, expected)
  assert.equal(await gm.locator('article[data-state=connected]').count(), 0)
  for (const admit of await gm.locator('.accept').all()) await admit.click()
  await guest.locator('article[data-state=connected]').waitFor()
  if (android) {
    await find(/^(Connected|Verbunden)$/)
    console.log('Android:', (await find(/^(Direct|Direkt) · (host|srflx|prflx) ↔ (host|srflx|prflx)$/)).text)
  }
  console.log('Host:', await gm.locator('article small').allTextContents())
  console.log('Browser:', await guest.locator('article small').innerText())
  await mkdir('artifacts', { recursive: true })
  await gm.screenshot({ path: 'artifacts/lobby.png', fullPage: true })
  await gm.locator('#toggle').click()
  await gm.locator('#invite').waitFor({ state: 'hidden' })
  for (let i = 0; i < 30 && sockets.clients.size; i++) await delay(100)
  assert.equal(sockets.clients.size, 0)
  await new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  if (fixture) {
    await fixture.stop()
    fixture = null
    console.log('Local STUN fixture stopped.')
  }
  console.log('Signaling sockets: 0. HTTP server stopped.')
  for (let i = 1; i <= 2; i++) {
    await gm.locator('#roll').click()
    await gm.waitForFunction(([n, i]) => [...document.querySelectorAll('.result')].filter(
      r => r.textContent.startsWith('Check ' + i + ' · D100 rolled ')).length === n, [expected, i])
    const browserRoll = await gm.locator('article[data-client=Browser] .result').innerText()
    assert.equal(browserRoll, await guest.locator('.result').innerText())
    if (android) {
      const actual = await gm.locator('article[data-client="Hero Dossier"] .result').innerText()
      const result = (await find(/^(Check|Test) /)).text
      assert.equal(actual, result.replace(/^Test /, 'Check ').replace('W100 ergab', 'D100 rolled'))
    }
    console.log('Matched at both ends:', await gm.locator('.result').allTextContents())
  }
  assert.equal(await gm.locator('#feed li').count(), 0)
  if (sheets) {
    const client = gm.locator('article[data-client="Hero Dossier"]')
    assert.equal(await client.locator('h3').innerText(), 'Mara Falk')
    assert.equal(await gm.locator('.hero').count(), 0)
    await toggleShare()
    await gm.locator('#sheetTab').click()
    await gm.locator('.hero').waitFor()
    assert.equal(await gm.locator('.hero h2').innerText(), 'Mara Falk')
    assert.equal(await gm.locator('.hero .stats strong').count(), 3)
    assert.equal(await guest.locator('.hero').count(), 0)
    const hp = Number(await gm.locator('progress').getAttribute('value'))
    const popup = gm.waitForEvent('popup')
    await gm.locator('#popout').click()
    const view = await popup
    await view.locator('progress').waitFor()
    await tap(/^(Characters|Charaktere)$/)
    await tap(/^(Play|Spielen)$/)
    await tap(/^−5$/)
    await view.waitForFunction(old => document.querySelector('progress').value < old, hp)
    const changed = Number(await view.locator('progress').getAttribute('value'))
    assert.equal(await gm.locator('progress').getAttribute('value'), String(changed))
    await gm.locator('summary').click()
    await gm.screenshot({path: 'artifacts/sheets.png', fullPage: true})
    console.log('Sheet visible on both GM views. HP:', hp, '→', changed)
    await tap(/^\+5$/)
    await gm.locator('#tableTab').click()
    const service = await adb('shell', 'dumpsys', 'activity', 'services', 'de.heldenakte.htbah')
    assert.match(service, /TableService/)
    assert.match(service, /isForeground=true/)
    await adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
    await adb('shell', 'input', 'keyevent', 'KEYCODE_SLEEP')
    try {
      await delay(15000)
      await gm.locator('#roll').click()
      await gm.waitForFunction(() => [...document.querySelectorAll('.result')].filter(
        r => r.textContent.startsWith('Check 3 · D100 rolled ')).length === 2)
      console.log('Android replied while backgrounded with the screen off.')
    } finally {
      await adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP')
      await adb('shell', 'wm', 'dismiss-keyguard')
      await adb('shell', 'am', 'start', '-W', '-n', 'de.heldenakte.htbah/.MainActivity')
    }
    await tap(/^(Campaigns|Kampagnen)$/)
    await tap(/^master-mind · (Connected|Verbunden)$/)
    await toggleShare()
    await view.locator('progress').waitFor({state:'detached'})
    assert.equal(await gm.locator('.hero').count(), 0)
    console.log('Revocation cleared both GM views.')
    await view.close()
  }
  await guest.locator('#die').selectOption('20')
  await guest.locator('#throw').click()
  await gm.locator('#feed li').waitFor()
  assert.equal(await gm.locator('#feed strong').innerText(), 'Mara')
  assert.equal(await gm.locator('#feed b').innerText(), await guest.locator('#feed b').innerText())
  console.log('Browser roll:', await gm.locator('#feed small').innerText())
  if (android) {
    if (!sheets) await tap(/^(Back to campaigns|Zurück zu Kampagnen)$/)
    await tap(/^(Dice|Würfel)$/)
    await tap(/^D6$|^W6$/)
    await tap(/^Roll 1D6$|^1W6 würfeln$/)
    if (process.argv.includes('--tray')) {
      await tap(/^(Throw|Werfen)$/)
      await tap(/^(Keep roll|Übernehmen)$/)
    }
    await gm.waitForFunction(() => document.querySelectorAll('#feed li').length === 2)
    const first = gm.locator('#feed li').first()
    const value = (await find(/^(Individual rolls|Einzelwürfe)/)).text.match(/\d+$/)[0]
    assert.equal(await first.locator('strong').innerText(), sheets ? 'Mara Falk' : 'Hero Dossier')
    assert.equal(await first.locator('b').innerText(), value)
    assert.ok((await first.locator('small').innerText()).includes('1D6 · [' + value + ']'))
    assert.equal(await guest.locator('#feed li').count(), 1)
    console.log('Android roll:', await first.locator('small').innerText())
  }
  await gm.screenshot({path: 'artifacts/live.png', fullPage: true})
  if (android) {
    await tap(/^(Leave table|Tisch verlassen)$/)
    await gm.locator('article[data-client="Hero Dossier"][data-state="failed"]').waitFor()
    await tap(/^Roll 1D6$|^1W6 würfeln$/)
    if (process.argv.includes('--tray')) {
      await tap(/^(Throw|Werfen)$/)
      await tap(/^(Keep roll|Übernehmen)$/)
    }
    await delay(500)
    assert.equal(await gm.locator('#feed li').count(), 2)
    console.log('No new Android rolls shared after leaving.')
  }
  assert.deepEqual(errors, [])
  console.log('PASS', android ? 'mixed Android / browser' : 'browser')
} catch (error) {
  console.error(error.message?.replace(/join#[\w-]+/g, 'join#[redacted]'))
  console.error('Host:', await gm?.locator('article').allTextContents())
  console.error('Guest:', await guest?.locator('article, #guestStatus').allTextContents())
  if (android) console.error('Android:', (await screen()).map(n => n.text).filter(s => /direct|connection|invitation|lobby|table|master|Waiting|network|error/i.test(s) && !s.includes('#')))
  process.exitCode = 1
} finally {
  if (fixture) await fixture.stop()
  await Promise.all(browsers.map(b => b.close()))
  for (const s of sockets.clients) s.terminate()
  sockets.close()
  server.close()
}
