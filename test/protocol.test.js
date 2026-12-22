import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import WebSocket from 'ws'
import { validSheet } from '../public/sheets.js'
import { searchReplies } from '../table-search.js'
import { createLobby } from '../server.js'
import { lanHost, lanPeers } from '../discovery.js'
import { validDescription, selectedPath, iceServers } from '../public/direct.js'
import { validateRoll, formatRoll } from '../public/rolls.js'

const data = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel\r\na=candidate:1 1 udp 100 127.0.0.1 55555 typ host\r\n'

test('LAN startup never picks a public address or silently chooses between private networks', () => {
  const interfaces = { lan: [{ address: '203.0.113.1', cidr: '203.0.113.1/24' }] }
  assert.throws(() => lanHost(undefined, interfaces))
  interfaces.lan.push({ address: '192.168.1.25', cidr: '192.168.1.25/24' })
  assert.equal(lanHost(undefined, interfaces), '192.168.1.25')
  assert.throws(() => lanHost('0.0.0.0', interfaces))
  interfaces.lan.push({ address: '10.0.1.3', cidr: '10.0.1.3/24' })
  assert.throws(() => lanHost(undefined, interfaces))
  assert.equal(lanHost('10.0.1.3', interfaces), '10.0.1.3')
})

test('LAN discovery requires an explicit private interface and same-subnet peers', () => {
  const interfaces = { lan: [{ address: '192.168.1.25', cidr: '192.168.1.25/24', internal: false }] }
  for (const host of ['0.0.0.0', '127.0.0.1', '::', 'example.org', '203.0.113.1', '192.168.1.26']) {
    assert.equal(lanPeers(host, interfaces), null)
  }
  const accepts = lanPeers('192.168.1.25', interfaces)
  assert.ok(accepts('192.168.1.100'))
  assert.ok(!accepts('192.168.2.100'))
  assert.ok(!accepts('203.0.113.1'))
})

test('only data-only direct candidates are accepted', () => {
  assert.ok(validDescription(data))
  assert.ok(validDescription(data.replace('typ host', 'typ srflx')))
  assert.ok(!validDescription(data.replace('typ host', 'typ relay')))
  assert.ok(!validDescription(data + 'm=video 10 RTP/AVP 96\r\n'))
  assert.ok(!validDescription(data.split('a=candidate:')[0]))
  assert.throws(() => iceServers('turn:localhost:3478'))
  assert.throws(() => createLobby({stun: 'turns:localhost'}))
  assert.deepEqual(iceServers(''), [])
})

test('only the selected, successful pair counts, even with other successful candidates', () => {
  const stats = new Map([
    ['transport', {type:'transport', selectedCandidatePairId:'chosen'}],
    ['other', {state:'succeeded', localCandidateId:'a', remoteCandidateId:'b'}],
    ['a', {candidateType:'host'}], ['b', {candidateType:'prflx'}]
  ])
  assert.equal(selectedPath(stats), null)
  stats.set('chosen', stats.get('other'))
  assert.equal(selectedPath(stats), 'host ↔ prflx')
  stats.get('a').candidateType = 'relay'
  assert.throws(() => selectedPath(stats))
  stats.get('a').candidateType = 'host'
  stats.get('b').candidateType = 'relay'
  assert.throws(() => selectedPath(stats))
})

test('reject duplicate or malformed rolls and preserve game information', () => {
  const roll = {id: 1, name: 'Climb', kind: 'SKILL', dice: [32], sides: 100, bonus:-10, multiplier:1,
    value:32, target:45, outcome:'SUCCESS', reroll:true, flash:true}
  assert.ok(validateRoll(roll, 0))
  assert.match(formatRoll(roll), /Target 45 · success · IP reroll/)
  assert.ok(!validateRoll(roll, 1))
  assert.ok(!validateRoll({...roll, dice:[101]}, 0))
  const damage = {...roll, kind:'DAMAGE', dice:[4,8], sides:10, bonus:2, multiplier:2, value:28, outcome:'RESULT'}
  assert.ok(validateRoll(damage, 0))
  assert.ok(!validateRoll({...damage, value:29}, 0))
  assert.ok(!validateRoll({...damage, dice:Array(101).fill(1)}, 0))
})

async function lobby(t, ttl) {
  const { server, sockets } = createLobby({ ttl })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    for (const client of sockets.clients) client.terminate()
    sockets.close()
    server.close()
  })
  return async () => {
    const client = new WebSocket('ws://127.0.0.1:' + server.address().port + '/lobby')
    await once(client, 'open')
    return client
  }
}
async function message(ws) { return JSON.parse((await once(ws, 'message'))[0]) }
function write(ws, msg) { ws.send(JSON.stringify(msg)) }

test('a guest cannot forward gameplay over the signaling connection', async t => {
  const connect = await lobby(t)
  const gm = await connect()
  write(gm, {type:'create'})
  const {token} = await message(gm)
  const guest = await connect()
  write(guest, {type:'join', token})
  const {id} = await message(gm)
  write(gm, {type:'offer', id, sdp:data, secret:'local only'})
  assert.deepEqual(await message(guest), {type:'offer', sdp:data, stun:''})
  write(guest, {type:'roll', value:99})
  assert.equal((await once(guest, 'close'))[0], 1008)
})

test('expired room links stop admitting players', async t => {
  const connect = await lobby(t, 100)
  const gm = await connect()
  write(gm, {type:'create'})
  const { token } = await message(gm)
  await once(gm, 'close')
  const guest = await connect()
  write(guest, {type:'join', token})
  assert.equal((await once(guest, 'close'))[0], 1008)
})

test('only bounded character sheets with consistent health and stats are rendered', () => {
  const sheet = {
    name: 'Mara', profession: 'Scout', hp: 87, maxHp: 100, unconscious: false, rage: false,
    groups: Array(3).fill({aptitude: 12, inspiration: 1, maximum: 2}),
    skills: [{name: 'Sailing', group: 0, value: 44}], advantages: [], disadvantages: [],
    traits: [], weapons: ['Bow'], truncated: false
  }
  assert.ok(validSheet(sheet))
  for (const change of [{hp: -1}, {hp: 101}, {maxHp: 0}, {hp: '80'}, {groups: []}, {name: 42},
      {skills: [null]}, {skills: Array(81).fill(sheet.skills[0])}, {weapons: [42]}, {rage: 1}]) {
    assert.ok(!validSheet({...sheet, ...change}))
  }
})

test('Wi-Fi search exposes only listed tickets and only for a valid query', () => {
  const rooms = [{token: 'hidden'}, {token: 'private', listing: {code: '123ABC', ticket: 'ticket'}}]
  const query = 'MM1 12345678-9abc-4def-8123-456789abcdef'
  assert.deepEqual(searchReplies(query, 8787, rooms), [query + ' 8787 123ABC ticket'])
  assert.deepEqual(searchReplies('invalid', 8787, rooms), [])
  assert.deepEqual(searchReplies(query, 0, rooms), [])
  assert.deepEqual(searchReplies(query, 8787, [{token:'hidden'}]), [])
})
