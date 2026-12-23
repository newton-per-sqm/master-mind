import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'

const run = promisify(execFile)
const serial = process.env.ANDROID_SERIAL
export async function adb(...args) {
  if (!/^emulator-\d+$/.test(serial)) throw Error('Set ANDROID_SERIAL to a disposable emulator.')
  return (await run('adb', ['-s', serial, ...args], { timeout: 15000 })).stdout
}

export async function screen() {
  const xml = await adb('exec-out', 'uiautomator', 'dump', '/dev/tty')
  return [...xml.matchAll(/<node [^>]+>/g)].map(([node]) => {
    const [, x, y, right, bottom] = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/) || []
    const text = node.match(/ text="([^"]*)"/)?.[1]
    const checkable = node.includes('checkable="true"')
    return { text, checkable, x: (+x + +right) >> 1, y: (+y + +bottom) >> 1 }
  })
}

export async function find(pattern) {
  for (let i = 0; i < 5; i++) {
    const node = (await screen()).find(({ text }) => pattern.test(text))
    if (node) return node
    await delay(350)
  }
  throw Error('Missing Android control: ' + pattern)
}

export async function tap(pattern) {
  const { x, y } = await find(pattern)
  await adb('shell', 'input', 'tap', String(x), String(y))
}

export async function returnToSheet() {
  await tap(/^(Characters|Charaktere)$/)
  // Older Hero Dossier builds always reopen the character list.
  const next = await find(/^(Character sheet|Charakterbogen|Play|Spielen)$/)
  if (/^(Play|Spielen)$/.test(next.text)) await tap(/^(Play|Spielen)$/)
  await find(/^Mara Falk$/)
}

export async function throwDice() {
  await tap(/^(Throw|Werfen)$/)
  await delay(1900)
}

export async function toggleShare() {
  const button = (await screen()).find(({ checkable }) => checkable)
  if (!button) throw Error('Missing sheet switch')
  await adb('shell', 'input', 'tap', String(button.x), String(button.y))
}

export async function prepare(invitation, useSheet = false) {
  const app = 'de.heldenakte.htbah'
  await adb('shell', 'am', 'start', '-S', '-W', '-n', app + '/.MainActivity')
  if (useSheet) {
    await tap(/^(Play|Spielen|Open example character|Beispielcharakter öffnen)$/)
    await find(/^Mara Falk$/)
  }
  await tap(/^(Campaigns|Kampagnen)$/)
  await tap(/^(Join master-mind|master-mind beitreten)$/)
  await tap(/^(Invitation link|Einladungslink)$/)
  if (!/^http:\/\/[0-9.]+:\d+\/join#[a-zA-Z0-9_-]+$/.test(invitation)) throw Error('Expected local test URL')
  await adb('shell', 'input', 'text', invitation)
  await adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
  await delay(500)
  await find(/^(Join table|Tisch beitreten)$/)
}
