import { id } from './adventure.js'
import { attackResult, maxTargets, validReply } from './exchange.js'
import { esc, btn, edit, line, number, tick } from './forms.js'

// Offers are short-lived. The adventure stores only the GM's final decisions.
export function interaction({ combat, linked, actor, active, name, change, draw, log, previousHP }) {
  const exposed = new Set()
  const receipts = new Map()
  const history = new Map()
  let offer, defense, feedback = ''
  const combatPeer = key => linked(key)?.combat ? linked(key) : null
  const targets = () => combat().order.filter(p => !p.delay && actor(p.id) && active(p.id)).map(p => p.id)
  const labels = keys => {
    const names = keys.map(k => Array.from(name(k).trim()).slice(0,36).join(''))
    return names.map((value,i) => names.indexOf(value) === names.lastIndexOf(value) ? value : value+' #'+(i+1))
  }
  const send = (peer, kind, data = {}) => {
    const msg = { type:'combat', kind, encounter:combat().id, request:id(), ...data }
    peer.send(msg)
    return { ...msg, peer }
  }
  function cancel(p) {
    if (p?.peer.admitted) p.peer.send({ type:'combat', kind:'cancel', request:p.request, encounter:p.encounter })
  }
  function cancelTurn() {
    cancel(offer)
    offer = null
    feedback = ''
  }
  function reset() {
    cancelTurn()
    cancelDefense()
    exposed.clear()
    // Confirmed damage remains actionable even if the GM closes the encounter.
    history.clear()
    receipts.clear()
  }
  function validTurn(p) {
    const c = combat()
    const current = new Set(targets())
    const names = labels(p.keys)
    return c?.id === p.encounter && c.round === p.round && c.turn === p.key &&
      active(p.key) && combatPeer(p.key) === p.peer &&
      p.keys.every((k,i) => exposed.has(k) && current.has(k) && names[i] === p.targets[i])
  }
  function sync() {
    if (offer && !validTurn(offer)) {
      cancelTurn()
      feedback = 'The turn or available targets changed. Offer the attack again if needed.'
    }
  }
  function startTurn() {
    cancelTurn()
    const c = combat(), key = c.turn, peer = combatPeer(key)
    if (!key || !peer || !active(key)) return
    const keys = targets().filter(k => exposed.has(k))
    if (!keys.length || keys.length > maxTargets) {
      feedback = 'Select up to '+maxTargets+' visible targets to invite an attack.'
      return
    }
    offer = { ...send(peer,'attack',{ round:c.round, targets:labels(keys) }), key, keys }
  }
  function setTargets() {
    if (offer?.result) throw Error('Review or cancel the submitted attack first.')
    const available = targets()
    edit('Player targets','<p>Only checked NPC names appear on player turns. Changing this list cancels the current offer.</p>'+
      available.map(key => tick(name(key),'target',key,exposed.has(key))).join(''), (_,data) => {
        const keys = data.getAll('target')
        if (keys.length > maxTargets) throw Error('Select up to '+maxTargets+' targets.')
        exposed.clear()
        for (const k of keys) exposed.add(k)
        startTurn()
        draw()
      },'Share targets')
  }
  function receive(peer, msg) {
    if (!combat()) return
    if (msg.kind === 'hit') {
      const item = receipts.get(msg.request)
      if (!item || item.status || !validReply(msg,item,peer) || linked(item.key) !== peer) return
      item.status = msg.status
      draw()
      return
    }
    if (msg.kind === 'parry') {
      if (!defense || !validReply(msg,defense,peer) || linked(defense.key) !== peer ||
          !defense.form.isConnected || !defense.form.closest('dialog[open]')) return
      const done = defense
      defense = null
      if (!msg.declined) log(peer,msg)
      done.receive(msg)
      return
    }
    if (msg.kind !== 'attack' || !offer || offer.result || !validReply(msg,offer,peer) || !validTurn(offer)) return
    if (msg.declined) {
      feedback = 'Player passed.'
      offer = null
    } else {
      offer.result = msg
      log(peer,msg)
    }
    draw()
  }
  function review() {
    const p = offer
    if (!p?.result || !validTurn(p)) throw Error('This turn is no longer available.')
    const m = p.result, key = p.keys[m.target], n = actor(key)
    const { result, hit, multiplier, damage } = attackResult(m)
    const dice = hit ? ' · ['+m.dice.join(', ')+'] bonus '+m.bonus+' × '+multiplier : ''
    edit('Review player attack',`<p>${esc(name(p.key))} → ${esc(n.name)} · ${esc(m.weapon)}</p>
      <p>${m.physical?'Physical':'Digital'} · D100 ${m.die} / ${m.value} · ${result}${dice}</p>
      ${number('Final damage · includes all effects','amount',damage,0,hit ? 10000000 : 0)}
      <p id="afterHit" role="status"></p>`, d => {
      if (p !== offer || !validTurn(p)) throw Error('The active player or target changed.')
      const amount = +d.amount
      const before = { hp:n.hp, condition:n.condition }
      const c = combat(), event = { id:id(), round:c.round, actor:p.key, target:key, move:0,
        damage:amount, parry:false, source:m.physical?'Physical · player':'Digital · player', result }
      if (amount) {
        previousHP.delete(key)
        n.hp = Math.max(0, n.hp - amount)
        n.condition = !n.hp ? 'Deceased' : n.hp < 10 || before.hp - n.hp > 60 ? 'Unconscious' : 'Wounded'
      }
      c.events.push(event)
      history.set(event.id,{ before, hp:n.hp, condition:n.condition, peer:p.peer })
      offer = null
      feedback = 'Attack confirmed.'
      send(p.peer,'outcome',{amount})
      change()
    },'Confirm attack',form => {
      form.oninput = () => {
        form.querySelector('#afterHit').textContent = n.name+' · '+n.hp+' → '+Math.max(0,n.hp - Number(form.elements.amount.value))+' HP'
      }
      form.oninput()
    })
  }
  function undoPlayer(event) {
    const item = history.get(event.id), n = actor(event.target)
    if (!item || n.hp !== item.hp || n.condition !== item.condition || item.before.hp > n.maxHp) {
      throw Error('The NPC changed. Review HP manually.')
    }
    Object.assign(n,item.before)
    combat().events.pop()
    history.delete(event.id)
    if (item.peer === linked(event.actor)) send(item.peer,'correction')
    feedback = 'Attack reversed.'
    change()
  }
  function notifyHit(action, before, amount) {
    const peer = combatPeer(action.target)
    if (!peer || amount <= 0) return
    const item = send(peer,'hit',{request:action.id, before, amount, after:Math.max(0,before-amount)})
    receipts.set(item.request,{ ...item, key:action.target })
  }
  function reverse(event) {
    const item = receipts.get(event.id)
    if (item && item.peer === linked(event.target)) {
      cancel(item)
      send(item.peer,'correction')
    }
    receipts.delete(event.id)
  }
  function receipt(event) {
    const item = receipts.get(event.id)
    if (!item) return ''
    if (item.status === 'applied') return ' · Applied in Hero Dossier'
    if (item.status === 'manual') return ' · Acknowledged'
    return item.peer.admitted ? ' · Awaiting acknowledgement' : ' · Disconnected'
  }
  function cancelDefense(form) {
    if (!defense || (form && form !== defense.form)) return
    cancel(defense)
    defense = null
  }
  function askDefense(key, form, receive) {
    const peer = combatPeer(key)
    if (!peer) throw Error('Player unavailable.')
    cancelDefense()
    defense = { ...send(peer,'parry'),key,form,receive }
    form.closest('dialog').addEventListener('close',()=>cancelDefense(form),{once:true})
  }
  function controls(key) {
    if (combat().turn !== key || !combatPeer(key) || !active(key)) return ''
    const m = offer?.result
    const summary = m ? m.weapon+' → '+offer.targets[m.target]+' · '+attackResult(m).result+' · '+attackResult(m).damage+' damage' :
      offer ? 'Waiting for weapon and target…' : feedback
    return `<div class="playerAction"><strong>${esc(summary)}</strong>${line(
      m ? btn('Review attack','reviewAttack',key,'') : '',
      offer ? btn('Cancel attack','cancelPlayer') : btn('Offer attack','offerPlayer'))}</div>`
  }
  return { receive, startTurn, setTargets, reset, controls, review, sync, notifyHit, receipt, reverse,
    askDefense, cancelDefense, undoPlayer, hasUndo:key => history.has(key), cancelTurn,
    awaitingReview:() => !!offer?.result,
    expose:(key,visible) => visible ? exposed.add(key) : exposed.delete(key) }
}
