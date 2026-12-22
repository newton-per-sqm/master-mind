import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { createSocket } from 'node:dgram'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import WebSocket from 'ws'
import { lanHost } from '../discovery.js'
import { createLobby } from '../server.js'

const host = lanHost(process.env.TEST_HOST)
const { server, sockets, enableSearch } = createLobby()
const client = createSocket('udp4')
const query = 'MM1 ' + randomUUID()
const replies = []
const reply = async ws => JSON.parse((await once(ws, 'message', { signal: AbortSignal.timeout(3000) }))[0])
const send = (ws, msg) => ws.send(JSON.stringify(msg))
async function connect() {
  const ws = new WebSocket('ws://' + host + ':' + server.address().port + '/lobby')
  await once(ws, 'open')
  return ws
}
async function search() {
  replies.length = 0
  client.send(query, 48787, '239.255.87.87')
  await delay(350)
  return replies.filter(parts => parts[2] === String(server.address().port))
}
try {
  await enableSearch(host)
  server.listen(0, host)
  await once(server, 'listening')
  client.bind(0, host)
  await once(client, 'listening')
  client.setMulticastInterface(host)
  client.setMulticastTTL(1)
  client.on('message', (data, source) => {
    if (source.address === host && source.port === 48787 && data.toString().startsWith(query + ' ')) {
      replies.push(data.toString().split(' '))
    }
  })
  const gm = await connect()
  send(gm, {type: 'create'})
  const {token, searchable} = await reply(gm)
  assert.ok(searchable)
  assert.equal((await search()).length, 0)
  send(gm, {type: 'list', enabled: true})
  const {code} = await reply(gm)
  assert.match(code, /^[0-9A-F]{6}$/)
  const found = await search()
  assert.equal(found.length, 1)
  assert.equal(found[0][3], code)
  const ticket = found[0][4]
  assert.ok(ticket !== token && ticket.length === 24)
  const player = await connect()
  send(player, {type: 'join', token: ticket})
  assert.equal((await reply(gm)).type, 'peer')
  player.close()
  send(gm, {type: 'list', enabled: false})
  assert.equal((await reply(gm)).code, null)
  assert.equal((await search()).length, 0)
  const stale = await connect()
  send(stale, {type: 'join', token: ticket})
  assert.equal((await once(stale, 'close', { signal: AbortSignal.timeout(3000) }))[0], 1008)
  const qr = await connect()
  send(qr, {type: 'join', token})
  assert.equal((await reply(gm)).type, 'peer')
  console.log('PASS LAN multicast, hidden by default, ticket revocation, original QR still usable')
} finally {
  client.close()
  for (const ws of sockets.clients) ws.terminate()
  sockets.close()
  server.close()
}
