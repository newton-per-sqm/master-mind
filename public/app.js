import { initLanguage, knownError, label, localize, t } from './i18n.js'
import { sheetView, validSheet } from './sheets.js'
import qrcode from './qrcode.js'
import { iceServers, selectedPath, validDescription } from './direct.js'
import { validateRoll, formatRoll } from './rolls.js'
import { validPrompt } from './combat.js'
import { clearCombat, receiveCombat, refreshCombat } from './player.js'
import { attackResult, weaponName } from './exchange.js'
import { workspace } from './workspace.js'

const el = id => document.getElementById(id)
const host = location.pathname !== '/join'
const seats = new Map()
const invitation = location.hash.slice(1)
initLanguage(() => {
  renderSheets()
  desk?.redraw()
  if (!host) refreshCombat()
})
const renderSheets = host ? sheetView(seats) : () => {}
let lobby, stun = '', check = 0
let desk, prompt, opened = false, local = false
const initiative = el('initiative')

// A local game has no signaling socket, pending admissions or live character data.
function setTableMode(mode) {
  const offline = mode !== 'digital'
  if (offline === local) return true
  if (offline && (lobby || [...seats.values()].some(p => !p.done)) &&
      !confirm(t('Switch to local play? This closes the invitation and disconnects everyone at the table.'))) return false
  local = offline
  el('tabs').hidden = local
  label(el('tableLabel'), local ? 'master-mind · Local play' : 'master-mind · Live table')
  label(el('networkLabel'), local ? 'No connection required' : 'Direct WebRTC only')
  if (local) {
    if (lobby) {
      lobby.onopen = lobby.onmessage = lobby.onclose = null
      lobby.close(1000)
      lobby = null
      clearInvitation()
    }
    for (const seat of seats.values()) seat.end('Closed')
    seats.clear()
    el('peers').replaceChildren()
    el('feed').replaceChildren()
    el('noRolls').hidden = true
    opened = false
    render()
  }
  return true
}

function show(view) {
  if (local && view !== 'adventure') return
  for (const key of ['adventure','table','sheet']) {
    el(key+'Panel').hidden = key !== view
    el(key+'Tab').setAttribute('aria-pressed', String(key === view))
  }
  document.body.classList.toggle('adventures', view === 'adventure')
  const library = view === 'adventure'
  label(el('heading'), library ? 'Adventure library' : 'Your table')
  label(el('subtitle'), library ? 'Prepare a story or pick up where you left off.' :
    'Invite your party, follow rolls and watch character stats.')
  if (view === 'table' && !opened) { opened = true; openLobby() }
  if (view === 'adventure') desk?.refresh()
}

function render() {
  const members = [...seats.values()].filter(p => p.admitted)
  el('empty').hidden = seats.size > 0
  label(el('count'), '{0} connected', members.length)
  el('testArea').hidden = !host || !members.length
  el('playerDice').hidden = host || !members.length
  el('roll').disabled = members.some(p => p.pending || p.recovering)
  el('throw').disabled = members.some(p => p.recovering)
  renderSheets()
  desk?.refresh()
  if (!host) {
    const active = [...seats.values()].some(p => !p.done)
    el('leave').hidden = !active
    el('form').hidden = active
  }
}

function roll(sides = 100) {
  const n = new Uint16Array(1)
  do { crypto.getRandomValues(n) } while (n[0] >= 65536 - 65536 % sides)
  return 1 + n[0] % sides
}

function logRoll(name, msg) {
  const entry = document.createElement('li')
  const value = document.createElement('b')
  value.textContent = msg.value
  const body = document.createElement('div')
  const player = document.createElement('strong')
  player.textContent = name
  const details = document.createElement('small')
  label(details, () => formatRoll(msg))
  body.append(player, details)
  const time = document.createElement('time')
  time.textContent = new Date().toTimeString().slice(0, 8)
  entry.append(value, body, time)
  el('noRolls').hidden = true
  el('feed').prepend(entry)
  if (el('feed').children.length > 100) el('feed').lastChild.remove()
}

async function description(pc) {
  await pc.setLocalDescription()
  if (pc.iceGatheringState !== 'complete') {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('ICE gathering timed out.')), 12000)
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer)
          resolve()
        }
      }
    })
  }
  const sdp = pc.localDescription.sdp
  if (!validDescription(sdp)) throw new Error('No direct candidates available.')
  return sdp
}

class Seat {
  constructor(id, signal) {
    this.id = id
    this.sequence = 0
    this.pc = new RTCPeerConnection({ iceServers: iceServers(stun) })
    this.signal = signal
    this.row = el('seat').content.firstElementChild.cloneNode(true)
    localize(this.row)
    label(this.field('h3'), host ? 'New player' : 'Game master')
    this.field('.accept').onclick = () => this.admit()
    this.field('.deny').onclick = () => this.end('Declined')
    this.state('Connecting')
    el('peers').append(this.row)
    seats.set(id, this)
    render()
    this.timer = setTimeout(() => this.end('Direct connection timed out. Try another network.'), 25000)
    this.pc.onconnectionstatechange = () => {
      if (this.done) return
      const state = this.pc.connectionState
      if (state === 'disconnected' && !this.recovering) {
        this.recovering = true
        this.state('Reconnecting…', 'recovering')
        this.recoveryTimer = setTimeout(() => this.end('Connection timed out. Rejoin using an open invitation.'), 30000)
        render()
      } else if (state === 'connected' && this.recovering) {
        this.recovering = false
        clearTimeout(this.recoveryTimer)
        this.verify().then(() => {
          if (this.done || this.recovering) return
          if (this.admitted) this.state('Connected', 'connected')
          else this.state(this.client ? 'Pending' : 'Waiting')
          render()
        }).catch(error => this.end(knownError(error, 'Data channel error.')))
      } else if (['failed', 'closed'].includes(state)) {
        this.end('Direct connection lost. Rejoin using an open invitation.')
      }
    }
    this.pc.ondatachannel = event => {
      if (host || this.channel || event.channel.label !== 'table-v1') return this.end('Unexpected data channel.')
      this.bind(event.channel)
    }
  }
  field(selector) { return this.row.querySelector(selector) }
  state(text, code = 'waiting') {
    label(this.field('.state'), text)
    this.row.dataset.state = code
  }
  end(reason) {
    if (this.done) return
    this.done = true
    if (!host) { prompt = null; initiative.hidden = true; clearCombat() }
    this.sheet = null
    clearTimeout(this.recoveryTimer)
    this.admitted = false
    clearTimeout(this.timer)
    clearTimeout(this.replyTimer)
    this.pc.close()
    this.state('Closed', 'failed')
    label(this.field('small'), reason)
    this.field('.actions').hidden = true
    label(this.field('.result'), '')
    if (!host) this.signal.close()
    const dismiss = document.createElement('button')
    dismiss.className = 'outline'
    label(dismiss, 'Dismiss')
    dismiss.onclick = () => { this.row.remove(); seats.delete(this.id); render() }
    this.row.append(dismiss)
    render()
  }
  async negotiate(sdp) {
    try {
      if (sdp !== undefined) {
        if (!validDescription(sdp)) throw new Error('Invalid direct connection description.')
        await this.pc.setRemoteDescription({ type: host ? 'answer' : 'offer', sdp })
        if (host) return
      } else {
        this.bind(this.pc.createDataChannel('table-v1'))
      }
      const local = await description(this.pc)
      this.signal.send(JSON.stringify({ type: host ? 'offer' : 'answer', id: this.id, sdp: local }))
    } catch (error) { this.end(knownError(error, 'Setup failed.')) }
  }
  showPath() {
    label(this.field('small'), () => (this.client ? this.client + ' · ' : '') + t('Direct') + ' · ' + this.path)
  }
  async verify() {
    for (let attempt = 0; attempt <= 100 && !this.done; attempt++) {
      const path = selectedPath(await this.pc.getStats())
      if (path && !this.done && !this.recovering) {
        this.path = path
        this.showPath()
        return
      }
      await new Promise(resolve => setTimeout(resolve, 300))
    }
    throw new Error('Direct route could not be verified.')
  }
  send(data) {
    // Keep cancellation and replacement prompts ordered through route checks.
    this.outgoing = (this.outgoing || Promise.resolve()).then(async () => {
      if (this.done) return
      await this.verify()
      this.channel.send(JSON.stringify(data))
    }).catch(error => this.end(knownError(error, 'Data channel error.')))
    return this.outgoing
  }
  bind(channel) {
    this.channel = channel
    channel.onclose = () => this.end('Peer left the table.')
    channel.onerror = () => this.end('Data channel error.')
    channel.onopen = async () => {
      try {
        await this.verify()
        clearTimeout(this.timer)
        this.state('Waiting')
        const ice = this.pc.sctp?.transport?.iceTransport
        ice?.addEventListener('selectedcandidatepairchange', () => this.verify().catch(e => this.end(knownError(e, 'Data channel error.'))))
        if (!host) await this.send({ type: 'hello', client: 'Browser', name: el('name').value.trim(), initiativeVersion: 1, combatVersion: 1 })
        this.timer = setTimeout(() => this.end('Admission timed out.'), 120000)
      } catch (error) { this.end(knownError(error, 'Data channel error.')) }
    }
    // Keep ordered delivery across asynchronous route verification.
    let incoming = Promise.resolve()
    let queued = 0
    channel.onmessage = event => {
      if (++queued > 64) return this.end('Too many queued messages.')
      incoming = incoming.then(() => handle(event)).finally(() => { queued-- })
    }
    const handle = async event => {
      if (this.done) return
      try {
        const limit = this.admitted && this.client === 'Hero Dossier' ? 65536 : !host && this.combat ? 16384 : 2048
        if (typeof event.data !== 'string' || event.data.length > limit) throw new Error('Invalid message.')
        const msg = JSON.parse(event.data)
        await this.verify()
        if (host && !this.client && msg.type === 'hello' && ['Browser', 'Hero Dossier'].includes(msg.client) &&
            typeof msg.name === 'string' && msg.name.trim() && msg.name.length <= (msg.client === 'Hero Dossier' ? 80 : 32)) {
          this.client = msg.client
          this.combat = msg.combatVersion === 1
          this.initiative = msg.initiativeVersion === 1
          this.name = msg.name
          this.row.dataset.client = msg.client
          label(this.field('h3'), () => msg.name)
          this.field('.actions').hidden = false
          this.showPath()
          this.state('Pending')
        } else if (!host && !this.admitted && msg.type === 'welcome') {
          this.combat = msg.combatVersion === 1
          this.initiative = msg.initiativeVersion === 1
          if (msg.gameMode === 'digital') label(el('role'), 'Player · Connected play')
          this.admit()
        } else if (!host && this.admitted && this.initiative && validPrompt(msg) &&
            ['initiative','cancelInitiative'].includes(msg.type)) {
          if (msg.type === 'initiative') {
            prompt = { request: msg.request, encounter: msg.encounter }
            initiative.elements.die.value = ''
            initiative.elements.modifier.value = '0'
            label(initiative.querySelector('button'), 'Roll initiative')
            initiative.hidden = false
            initiative.elements.actionValue.focus()
          } else if (prompt?.request === msg.request && prompt.encounter === msg.encounter) {
            initiative.hidden = true
            prompt = null
          }
        } else if (!host && this.admitted && this.combat && msg.type === 'combat') {
          receiveCombat(this, msg, roll)
        } else if (host && this.admitted && this.combat && msg.type === 'combatReply') {
          desk?.combatReply(this, msg)
        } else if (host && this.admitted && this.initiative && msg.type === 'initiativeResult') {
          if (desk?.reply(this,msg) && !msg.declined) logInitiative(this.name,msg)
        } else if (!host && this.admitted && msg.type === 'check' && Number.isSafeInteger(msg.id) && msg.id > (this.last || 0)) {
          this.last = msg.id
          const value = roll()
          await this.send({ type: 'result', id: msg.id, value })
          this.result(msg.id, value)
        } else if (host && this.admitted && this.client === 'Hero Dossier' && msg.type === 'sheet' &&
                   (msg.sheet === null || validSheet(msg.sheet))) {
          this.sheet = msg.sheet
          renderSheets()
          desk?.refresh()
        } else if (host && this.admitted && msg.type === 'roll' && validateRoll(msg, this.sequence)) {
          this.sequence = msg.id
          logRoll(this.field('h3').textContent, msg)
          desk?.receiveRoll(this, msg)
        } else if (host && this.admitted && this.pending && msg.type === 'result' &&
                   msg.id === this.pending && Number.isInteger(msg.value) && msg.value >= 1 && msg.value <= 100) {
          this.pending = null
          clearTimeout(this.replyTimer)
          this.result(msg.id, msg.value)
          render()
        } else if (host && this.admitted && msg.type === 'result' && Number.isSafeInteger(msg.id) &&
                   msg.id > 0 && msg.id <= this.lastRequest) {
          // A delayed automatic check is harmless, even after a newer request.
          return
        } else this.end('Unexpected message.')
      } catch { this.end('Invalid message or direct route.') }
    }
  }
  admit() {
    if (this.admitted || this.done) return
    clearTimeout(this.timer)
    this.admitted = true
    this.field('.actions').hidden = true
    this.state('Connected', 'connected')
    if (host) this.send({ type: 'welcome', gameMode: 'digital', sheetVersion: 1, initiativeVersion: this.initiative ? 1 : 0,
      combatVersion: this.combat ? 1 : 0 })
    render()
  }
  request(id) {
    if (!this.admitted || this.pending) return
    this.pending = id
    this.lastRequest = id
    label(this.field('.result'), 'Waiting for a roll…')
    this.replyTimer = setTimeout(() => {
      this.pending = null
      label(this.field('.result'), 'No test reply yet. The seat stays open.')
      render()
    }, 10000)
    this.send({ type: 'check', id })
  }
  result(id, value) {
    label(this.field('.result'), 'Check {0} · D100 rolled {1}', id, value)
  }
}

function clearInvitation() {
  label(el('status'), 'Closed')
  el('status').classList.remove('open')
  label(el('toggle'), 'Open lobby')
  el('toggle').classList.remove('outline')
  el('toggle').disabled = false
  el('invite').hidden = true
  el('link').value = ''
  el('qr').replaceChildren()
  el('closed').hidden = false
}

function openLobby() {
  if (lobby || local) return
  const socket = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/lobby')
  lobby = socket
  el('toggle').disabled = el('join').disabled = true
  label(el('guestStatus'), 'Contacting lobby…')
  label(el('status'), 'Opening')
  socket.onopen = () => socket.send(JSON.stringify(host ? { type: 'create' } : { type: 'join', token: invitation }))
  socket.onmessage = event => {
    const msg = JSON.parse(event.data)
    if (host && msg.type === 'created') {
      stun = msg.stun
      el('nearby').hidden = !msg.searchable
      el('list').checked = false
      el('list').disabled = false
      label(el('listing'), 'Nearby players can find this table. You still approve each seat.')
      const link = location.origin + '/join#' + msg.token
      el('link').value = link
      const code = qrcode(0, 'M')
      code.addData(link)
      code.make()
      el('qr').innerHTML = code.createSvgTag({ cellSize: 5, margin: 20 })
      el('toggle').disabled = false
      label(el('toggle'), 'Close lobby')
      el('toggle').classList.add('outline')
      label(el('status'), 'Open')
      el('status').classList.add('open')
      el('invite').hidden = false
      el('closed').hidden = true
      if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname))
        label(el('hint'), 'Local link. Open the host page via its LAN address to invite other devices.')
    } else if (host && msg.type === 'listed') {
      el('list').checked = !!msg.code
      el('list').disabled = !!msg.unavailable
      label(el('listing'), msg.code ? 'Visible on Wi-Fi · Table {0}' :
        msg.unavailable ? 'Wi-Fi search unavailable. Share the QR code or link.' : 'Hidden from Wi-Fi search.', msg.code)
    } else if (host && msg.type === 'peer') {
      if (seats.size >= 12) {
        const previous = [...seats.values()].find(s => s.done)
        if (!previous) return
        previous.row.remove()
        seats.delete(previous.id)
      }
      new Seat(msg.id, socket).negotiate()
    } else if (host && msg.type === 'answer') {
      seats.get(msg.id)?.negotiate(msg.sdp)
    } else if (!host && msg.type === 'offer') {
      stun = msg.stun
      label(el('guestStatus'), 'The host must approve your seat. Test rolls reply automatically.')
      new Seat('host', socket).negotiate(msg.sdp)
    }
  }
  socket.onclose = event => {
    lobby = null
    el('toggle').disabled = el('join').disabled = false
    if (host) {
      clearInvitation()
      label(el('closed'), event.code === 1000 ? 'The invitation has expired. Direct connections stay active.' :
        'Lobby unavailable. Existing direct connections stay active.')
    } else if (!seats.size || event.code !== 1000) {
      label(el('guestStatus'), 'Invitation closed or unavailable. Ask the host for a new link.')
    } else {
      label(el('guestStatus'), 'Signaling closed. Test rolls use the direct connection only.')
    }
  }
}

label(el('count'), '{0} connected', 0)
el('host').hidden = !host
el('guest').hidden = host
el('throw').onclick = async () => {
  const seat = seats.get('host')
  if (!seat?.admitted) return
  const sides = Number(el('die').value)
  const value = roll(sides)
  const msg = { type: 'roll', id: ++seat.sequence, kind: 'FREE', name: 'Free roll', dice: [value],
    sides, value, bonus: 0, multiplier: 1, reroll: false, flash: false, outcome: 'RESULT' }
  await seat.send(msg)
  if (!seat.done) logRoll(el('name').value.trim(), msg)
}
el('list').onchange = () => {
  if (!host || lobby?.readyState !== WebSocket.OPEN) return
  el('list').disabled = true
  lobby.send(JSON.stringify({ type: 'list', enabled: el('list').checked }))
}
el('toggle').onclick = () => lobby ? lobby.close(1000) : openLobby()
el('roll').onclick = () => {
  check++
  for (const seat of seats.values()) seat.request(check)
  render()
}
el('copy').onclick = async () => {
  el('link').select()
  try { await navigator.clipboard.writeText(el('link').value); label(el('copy'), 'Copied') }
  catch { label(el('copy'), document.execCommand('copy') ? 'Copied' : 'Select') }
  setTimeout(() => { label(el('copy'), 'Copy') }, 1800)
}

function logInitiative(name, msg) {
  logRoll(name, { name: () => msg.physical ? t('Initiative · Physical') : 'Initiative',
    value: msg.value, dice: [msg.die], bonus: msg.action + msg.modifier, outcome: 'RESULT', sides: 10 })
}

if (host) {
  for (const view of ['adventure','table','sheet']) el(view+'Tab').onclick = () => show(view)
  show('adventure')
  desk = await workspace(seats,roll,show,setTableMode,(peer,msg) => {
    const parry = msg.kind === 'parry'
    logRoll(peer.name,{ name:() => t(parry?'Parry':'Attack')+' · '+weaponName(msg), value:msg.die,
      dice:[msg.die], sides:100, target:msg.value, outcome:'RESULT' })
    if (!parry && msg.dice.length) {
      const { damage,multiplier } = attackResult(msg)
      logRoll(peer.name,{ name:() => t('Damage')+' · '+weaponName(msg), value:damage, dice:msg.dice,
        sides:10, bonus:msg.bonus, multiplier, outcome:'RESULT' })
    }
  })
} else {
  initiative.elements.die.oninput = () => {
    label(initiative.querySelector('button'), initiative.elements.die.value ? 'Send result' : 'Roll initiative')
  }
  function answer(declined) {
    const seat = seats.get('host')
    if (!prompt || !seat?.admitted) return
    const msg = { type: 'initiativeResult', ...prompt, declined }
    if (!declined) {
      const { actionValue, modifier, die } = initiative.elements
      msg.action = Number(actionValue.value)
      msg.modifier = Number(modifier.value)
      msg.physical = !!die.value
      msg.die = msg.physical ? Number(die.value) : roll(10)
      msg.value = msg.die + msg.action + msg.modifier
      logInitiative(el('name').value.trim(), msg)
    }
    prompt = null
    initiative.hidden = true
    seat.send(msg)
  }
  initiative.onsubmit = event => { event.preventDefault(); answer(false) }
  el('decline').onclick = () => answer(true)
  label(el('role'), 'Player')
  label(el('heading'), 'Join a table')
  label(el('subtitle'), 'Connect directly to the game master.')
  label(el('partyTitle'), 'Connection')
  label(el('emptyTitle'), 'Ready to join')
  label(el('emptyText'), 'Once admitted, your device will answer test rolls automatically.')
  el('form').onsubmit = event => {
    event.preventDefault()
    if (!el('name').value.trim()) return
    el('peers').replaceChildren()
    seats.clear()
    openLobby()
  }
  el('leave').onclick = () => seats.get('host')?.end('You left the table.')
}
