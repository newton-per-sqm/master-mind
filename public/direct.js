// Both the signaling service and the endpoints reject non-data and relayed offers.
export function validDescription(sdp) {
  if (typeof sdp !== 'string' || sdp.length > 24000 || !sdp.startsWith('v=0')) return false
  const lines = sdp.split(/\r\n|\r|\n/)
  const media = lines.filter(line => line.startsWith('m='))
  return media.length === 1 && media[0].startsWith('m=application ') &&
    lines.some(line => line.startsWith('a=candidate:')) &&
    lines.every(line => !line.startsWith('a=candidate:') || /\styp\s+(host|srflx|prflx)(\s|$)/.test(line)) &&
    !/\btyp\s+relay\b/i.test(sdp)
}

export function selectedPath(stats) {
  for (const transport of stats.values()) {
    if (transport.type !== 'transport' || !transport.selectedCandidatePairId) continue
    const pair = stats.get(transport.selectedCandidatePairId)
    if (pair?.state !== 'succeeded') continue
    const local = stats.get(pair.localCandidateId)
    const remote = stats.get(pair.remoteCandidateId)
    const allowed = ['host', 'srflx', 'prflx']
    if (local?.candidateType === 'relay' || remote?.candidateType === 'relay')
      throw new Error('Relayed connections are disabled.')
    if (allowed.includes(local?.candidateType) && allowed.includes(remote?.candidateType))
      return local.candidateType + ' ↔ ' + remote.candidateType
  }
  return null
}

export function iceServers(stun) {
  if (!stun) return []
  if (!/^stun:[a-z0-9.-]+(:[0-9]{1,5})?$/i.test(stun)) throw new Error('Expected a STUN URL.')
  return [{ urls: stun }]
}
