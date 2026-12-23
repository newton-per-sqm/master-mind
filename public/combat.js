import { t } from './i18n.js'
import { id, byId, token } from './adventure.js'

export function encounter() {
  return { id: id(), order: [], turn: '', round: 0, queue: [], events: [] }
}

export function recruit(combat, key, delay = false) {
  if (byId(combat.order,key)) return
  combat.order.push({ id: key, score: null, source: '', spent: combat.events.some(e =>
    e.round === combat.round && e.target === key && e.parry), delay })
}

export function initiativeOrder(combat) {
  combat.order.sort((a,b) => (b.score ?? -Infinity) - (a.score ?? -Infinity))
}

export function advance(combat, active) {
  if (combat.order.some(row => row.score === null)) throw Error('Complete initiative first.')
  const from = combat.order.findIndex(row => row.id === combat.turn)
  const next = combat.order.slice(from + 1).find(row => !row.delay && active(row.id))
  if (combat.round && next) {
    combat.turn = next.id
    return
  }
  const first = combat.order.find(row => active(row.id))
  if (!first) throw Error('No active participants.')
  combat.round++
  combat.turn = first.id
  combat.order.forEach(row => { row.spent = row.delay = false })
  combat.queue = []
}

export function validPrompt(msg) {
  return token(msg.encounter) && token(msg.request)
}
const within = (value,min,max) => Number.isInteger(value) && value >= min && value <= max
export function matches(msg, pending, peer) {
  return !!pending && pending.peer === peer && validPrompt(msg) && pending.request === msg.request &&
    pending.encounter === msg.encounter && (msg.declined === true || (within(msg.die,1,10) &&
      within(msg.action,0,2100000) && within(msg.modifier,-100,100) && typeof msg.physical === 'boolean' &&
      msg.value === msg.die + msg.action + msg.modifier))
}

// Mirrors Hero Dossier Rules.outcome. Critical intervals round down.
export function check(die, target) {
  if (!within(die,1,100) || !Number.isInteger(target)) throw Error('Enter a D100 and a target.')
  const t = Math.min(100, Math.max(0,target))
  if (die === 1 || die <= Math.floor(t/10)) return 'Critical hit'
  if (die === 100 || die > 100 - Math.floor((100-t)/10)) return 'Critical miss'
  return die <= t ? 'Hit' : 'Miss'
}
export function strike(move, hit, modifier, spent, defense) {
  const result = check(hit, move.value + modifier)
  const critical = result === 'Critical hit'
  const miss = result.toLowerCase().includes('miss')
  const eligible = !miss && !spent && !critical && move.kind !== 'firearm'
  const parry = eligible && !!defense
  const outcome = parry && check(defense.die, defense.target)
  const blocked = parry && outcome.toLowerCase().includes('hit')
  const half = blocked && move.kind === 'weapon' && defense.unarmed
  return { result, critical, eligible, parry, half: !!half, damaging: !miss && (!blocked || half),
    label: result + (blocked ? half ? ' · Half parry' : ' · Parried' : parry ? ' · Parry failed' : '') }
}
export function damage(move, strike, { dice, total, skin, rage, attackerRage }) {
  if (!strike.damaging) return 0
  if (!Array.isArray(dice) || dice.length !== move.count || !dice.every(n => within(n,1,10))) {
    throw Error(t('Enter exactly {0} D10 results from 1 to 10.', move.count))
  }
  if (total != null) {
    if (!within(total,0,10000000)) throw Error('Enter a non-negative final total.')
    return total
  }
  let loss = Math.max(0,dice.reduce((a,b) => a+b,move.bonus))
  if (strike.critical) loss *= 2
  if (attackerRage) loss *= 2
  if (strike.half) loss = Math.ceil(loss/2)
  if (skin) loss = Math.ceil(loss/2)
  if (rage) loss *= 2
  return loss
}
export function hurt(hp, loss, unconscious = false) {
  const after = Math.max(0, hp-loss)
  return { hp: after, condition: !after ? 'Deceased' :
    unconscious || after < 10 || hp-after > 60 ? 'Unconscious' : 'Active' }
}
export function applyStrike(combat, action, result, loss, source) {
  const defender = byId(combat.order,action.target)
  if (!defender || !combat.round || combat.turn !== action.actor || byId(combat.events,action.id) ||
      (result.parry && defender.spent)) throw Error('This action is no longer available.')
  if (result.parry) defender.spent = true
  combat.queue = combat.queue.filter(q => q.id !== action.id)
  combat.events.push({ ...action, damage: loss, parry: result.parry, round: combat.round, result: result.label, source })
}

// Runtime only. A late sheet can confirm an earlier hit without rolling back subsequent hits.
export function reconcile(previous, sheet) {
  if (!sheet) return undefined
  const current = { hp: sheet.hp, condition: !sheet.hp ? 'Deceased' : sheet.unconscious ? 'Unconscious' : 'Active',
    reported: sheet.hp, pending: [], conflict: false }
  if (!previous?.pending.length) return current
  const i = previous.pending.lastIndexOf(sheet.hp)
  if (i === previous.pending.length - 1) return current
  if (i >= 0) return { ...previous, reported: sheet.hp, pending: previous.pending.slice(i+1), conflict: false }
  return { ...previous, conflict: sheet.hp !== previous.reported }
}

// Standard conditions have stable names in existing backups. Other text is free-form.
const conditions = ['Active', 'Unconscious', 'Deceased', 'Withdrawn', 'Wounded']
export const conditionName = value => conditions.includes(value) ? t(value) : value
export const conditionCode = value => conditions.find(code => t(code) === value) ?? value
