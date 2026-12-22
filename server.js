import http from 'node:http'
import https from 'node:https'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import { iceServers, validDescription } from './public/direct.js'
import { listenForTables } from './table-search.js'
import { discovery, lanHost, lanPeers } from './discovery.js'

const files = {
  '/': 'public/index.html', '/join': 'public/index.html',
  '/sheets.js': 'public/sheets.js',
  ...Object.fromEntries(['adventure.js','storage.js','combat.js','workspace.js','battle.js','forms.js','workspace.css',
    'exchange.js','player.js','interaction.js','i18n.js','de.js','modes.js']
    .map(name => ['/' + name, 'public/' + name])),
  '/style.css': 'public/style.css', '/app.js': 'public/app.js', '/direct.js': 'public/direct.js',
  '/qrcode.js': 'node_modules/qrcode-generator/dist/qrcode.mjs', '/rolls.js': 'public/rolls.js'
}
const token = () => randomBytes(18).toString('base64url')
const send = (socket, message) => {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
}
const reject = socket => socket.close(1008, 'Invalid or expired invitation or message')

export function createLobby({ stun = '', tls, ttl = 15 * 60_000 } = {}) {
  iceServers(stun)
  const rooms = new Map()
  let listedNetwork
  async function enableSearch(host) {
    if (tls || !lanPeers(host)) return
    const listener = await listenForTables(host, () => server.address()?.port, () => rooms.values())
    if (!listener) return
    listedNetwork = lanPeers(host)
    listener.on('error', () => {
      listedNetwork = null
      for (const room of rooms.values()) {
        room.listing = null
        send(room.host, { type: 'listed', code: null, unavailable: true })
      }
    })
    server.once('close', () => listener.close())
  }
  const serve = (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' ws: wss:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'")
    if (req.method !== 'GET' || !Object.hasOwn(files, req.url)) {
      res.writeHead(404).end()
      return
    }
    const file = files[req.url]
    const mime = file.endsWith('.html') ? 'text/html' : file.endsWith('.css') ? 'text/css' : 'text/javascript'
    res.writeHead(200, { 'Content-Type': mime + '; charset=utf-8' })
    res.end(readFileSync(new URL(file, import.meta.url)))
  }
  const server = tls ? https.createServer(tls, serve) : http.createServer(serve)
  const sockets = new WebSocketServer({ server, path: '/lobby', maxPayload: 32768,
    verifyClient: ({ origin, req }) => !origin || origin === (tls ? 'https://' : 'http://') + req.headers.host
  })
  sockets.on('connection', (socket, req) => {
    const remote = req.socket.remoteAddress
    let room, id
    const timeout = setTimeout(() => reject(socket), 30_000)
    socket.on('error', () => socket.terminate())
    socket.on('close', () => {
      clearTimeout(timeout)
      if (!room) return
      if (socket === room.host) {
        clearTimeout(room.expiry)
        rooms.delete(room.token)
        for (const peer of room.pending.values()) reject(peer)
      } else {
        room.pending.delete(id)
      }
    })
    socket.on('message', (raw, binary) => {
      if (binary || socket.readyState !== WebSocket.OPEN) return reject(socket)
      let msg
      try { msg = JSON.parse(raw.toString()) } catch { return reject(socket) }
      if (!msg || typeof msg !== 'object') return reject(socket)
      if (!room) {
        if (msg.type === 'create' && rooms.size < 64) {
          clearTimeout(timeout)
          room = { host: socket, token: token(), pending: new Map(), expiry: setTimeout(() => socket.close(1000, 'Expired'), ttl) }
          rooms.set(room.token, room)
          send(socket, { type: 'created', token: room.token, stun, searchable: !!listedNetwork })
          return
        }
        if (msg.type !== 'join') return reject(socket)
        const found = rooms.get(msg.token) || (typeof msg.token === 'string' && listedNetwork?.(remote)
          && [...rooms.values()].find(r => r.listing?.ticket === msg.token))
        if (!found || found.host.readyState !== WebSocket.OPEN || found.pending.size >= 8) return reject(socket)
        room = found
        id = token()
        room.pending.set(id, socket)
        send(room.host, { type: 'peer', id })
        return
      }
      if (socket === room.host && msg.type === 'list' && typeof msg.enabled === 'boolean') {
        room.listing = msg.enabled && listedNetwork
          ? { code: randomBytes(3).toString('hex').toUpperCase(), ticket: token() } : null
        send(socket, { type: 'listed', code: room.listing?.code || null, unavailable: !listedNetwork })
        return
      }
      // One complete offer and answer per connection. No generic forwarding API.
      if (socket === room.host && msg.type === 'offer' && validDescription(msg.sdp)) {
        const peer = room.pending.get(msg.id)
        if (!peer || peer.offered) return
        peer.offered = true
        send(peer, { type: 'offer', sdp: msg.sdp, stun })
        return
      }
      if (socket !== room.host && socket.offered && msg.type === 'answer' && validDescription(msg.sdp)) {
        send(room.host, { type: 'answer', sdp: msg.sdp, id })
        room.pending.delete(id)
        socket.close(1000, 'Signaling complete')
        return
      }
      reject(socket)
    })
  })
  return { server, sockets, enableSearch }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { TLS_KEY, TLS_CERT, PORT = '8787', STUN_URL } = process.env
  const HOST = process.argv.includes('--lan') ? lanHost(process.env.HOST) : (process.env.HOST || '127.0.0.1')
  const tls = TLS_KEY || TLS_CERT ? { key: readFileSync(TLS_KEY), cert: readFileSync(TLS_CERT) } : undefined
  const local = STUN_URL === undefined ? await discovery(HOST, Number(PORT)) : null
  const { server, enableSearch } = createLobby({ stun: local?.url ?? STUN_URL, tls })
  if (local) server.on('close', () => local.stop())
  await enableSearch(HOST).catch(error => console.warn('Wi-Fi search unavailable. QR and link still work.', error.code))
  server.listen(Number(PORT), HOST, () => {
    console.log('master-mind listening at ' + (tls ? 'https://' : 'http://') + HOST + ':' + server.address().port)
    if (local) console.log('LAN address discovery enabled on ' + local.url)
  })
}
