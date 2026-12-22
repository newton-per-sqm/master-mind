import { createSocket } from 'node:dgram'
import { once } from 'node:events'
import { lanPeers } from './discovery.js'

const group = '239.255.87.87'
const searchPort = 48787

// Only short-lived, explicitly listed rooms answer. The private QR token never leaves the lobby.
export function searchReplies(query, port, rooms) {
  if (!/^MM1 [a-f0-9-]{36}$/.test(query) || !port) return []
  const replies = []
  for (const { listing } of rooms) {
    if (listing) replies.push(query + ' ' + port + ' ' + listing.code + ' ' + listing.ticket)
    if (replies.length === 32) break
  }
  return replies
}

export async function listenForTables(host, getPort, rooms) {
  const local = lanPeers(host)
  if (!local) return null
  const socket = createSocket({ type: 'udp4', reuseAddr: true })
  let second = 0, responses = 0
  socket.on('message', (message, source) => {
    if (message.length !== 40 || !local(source.address) || source.port < 1024) return
    const now = Math.floor(Date.now() / 1000)
    if (now !== second) { second = now; responses = 0 }
    for (const reply of searchReplies(message.toString(), getPort(), rooms())) {
      if (++responses > 128) break
      socket.send(reply, source.port, source.address, () => {})
    }
  })
  try {
    socket.bind(searchPort)
    await once(socket, 'listening')
    socket.addMembership(group, host)
    return socket
  } catch (error) {
    socket.close()
    throw error
  }
}
