import { createSocket } from 'node:dgram'
import { once } from 'node:events'
import { BlockList, isIPv4 } from 'node:net'
import { networkInterfaces } from 'node:os'

const privateNetworks = new BlockList()
privateNetworks.addSubnet('10.0.0.0', 8)
privateNetworks.addSubnet('172.16.0.0', 12)
privateNetworks.addSubnet('192.168.0.0', 16)

export function lanHost(host, interfaces = networkInterfaces()) {
  const choices = Object.values(interfaces).flat().map(i => i.address)
    .filter(address => lanPeers(address, interfaces))
  if (host && choices.includes(host)) return host
  if (!host && choices.length === 1) return choices[0]
  if (!choices.length) throw Error('Join a private IPv4 network to share a table over LAN.')
  throw Error('Set HOST to the private address you want to share. Available addresses: ' + choices.join(', '))
}

// Only an explicit private interface address enables LAN discovery. Neither a
// wildcard bind nor a public interface should create an open STUN responder.
export function lanPeers(host, interfaces = networkInterfaces()) {
  if (!isIPv4(host) || !privateNetworks.check(host)) return null
  const iface = Object.values(interfaces).flat().find(i => i.address === host && !i.internal)
  if (!iface?.cidr) return null
  const subnet = new BlockList()
  subnet.addSubnet(host, Number(iface.cidr.split('/')[1]))
  return address => privateNetworks.check(address) && subnet.check(address)
}

// IPv4 STUN Binding only (RFC 8489, sections 5, 6 and 14.2). Report the
// caller's own address when a peer cannot resolve browser mDNS names.
export async function discovery(host, port = 0) {
  const allowed = lanPeers(host)
  if (!allowed) return null
  const socket = createSocket('udp4')
  const cookie = 0x2112a442
  let replies = 0
  let second = 0
  socket.on('message', (request, source) => {
    if (request.length < 20 || request.length > 1024 || request.readUInt16BE() !== 1 ||
        request.readUInt16BE(2) !== request.length - 20 || request.readUInt32BE(4) !== cookie) return
    if (!allowed(source.address)) return
    const now = Math.floor(Date.now() / 1000)
    if (now !== second) { second = now; replies = 0 }
    if (++replies > 128) return
    const response = Buffer.alloc(32)
    response.writeUInt16BE(0x0101)
    response.writeUInt16BE(12, 2)
    request.copy(response, 4, 4, 20)
    response.writeUInt16BE(0x0020, 20)
    response.writeUInt16BE(8, 22)
    response[25] = 1
    response.writeUInt16BE(source.port ^ (cookie >>> 16), 26)
    source.address.split('.').forEach((octet, i) => { response[28 + i] = Number(octet) ^ request[4 + i] })
    socket.send(response, source.port, source.address, () => {})
  })
  socket.bind(port, host)
  await once(socket, 'listening')
  return {
    url: 'stun:' + host + ':' + socket.address().port,
    stop: () => new Promise(resolve => socket.close(resolve))
  }
}
