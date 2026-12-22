import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'

const run = promisify(execFile)
const serial = process.env.ANDROID_SERIAL
async function adb(...args) {
  if (!/^emulator-\d+$/.test(serial)) throw Error('Set ANDROID_SERIAL to a disposable emulator.')
  return (await run('adb', ['-s', serial, ...args], { timeout: 15000 })).stdout
}

export async function screen() {
  const xml = await adb('exec-out', 'uiautomator', 'dump', '/dev/tty')
  return [...xml.matchAll(/<node [^>]+>/g)].map(([node]) => {
    const [, x, y, right, bottom] = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/) || []
    const text = node.match(/ text="([^"]*)"/)?.[1]
    return { text, x: (+x + +right) >> 1, y: (+y + +bottom) >> 1 }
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

export async function prepare(invitation) {
  const app = 'de.heldenakte.htbah'
  await adb('shell', 'am', 'start', '-S', '-W', '-n', app + '/.MainActivity')
  await tap(/^(Campaigns|Kampagnen)$/)
  await tap(/^(Join master-mind|master-mind beitreten)$/)
  await tap(/^(Invitation link|Einladungslink)$/)
  if (!/^http:\/\/[0-9.]+:\d+\/join#[a-zA-Z0-9_-]+$/.test(invitation)) throw Error('Expected local test URL')
  await adb('shell', 'input', 'text', invitation)
  await adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
  await delay(500)
  await find(/^(Join table|Tisch beitreten)$/)
}
