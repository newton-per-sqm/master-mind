import { t } from './i18n.js'
import { check, validPrompt } from './combat.js'

export const maxTargets = 24
const within = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
const label = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 80

export function validCombatMessage(msg) {
  if (msg.type !== 'combat' || !validPrompt(msg)) return false
  switch (msg.kind) {
    case 'attack':
      return within(msg.round, 1, 2100000) && Array.isArray(msg.targets) &&
        within(msg.targets.length, 1, maxTargets) && msg.targets.every(label)
    case 'parry': case 'cancel': case 'correction':
      return true
    case 'outcome': return within(msg.amount, 0, 10000000)
    case 'hit':
      return within(msg.amount, 1, 10000000) && within(msg.before, 1, 2100000) &&
        msg.after === Math.max(0, msg.before - msg.amount)
    default: return false
  }
}

// A target index only has meaning within this one turn's private offer.
export function validReply(msg, pending, peer) {
  if (!pending || pending.peer !== peer || !validPrompt(msg) || msg.type !== 'combatReply' ||
      msg.request !== pending.request || msg.encounter !== pending.encounter || msg.kind !== pending.kind) return false
  if (msg.kind === 'hit') return ['applied', 'manual'].includes(msg.status)
  if (msg.declined === true) return true
  if (!within(msg.die, 1, 100) || !within(msg.value, 0, 100) || !label(msg.weapon) ||
      typeof msg.physical !== 'boolean') return false
  if (msg.kind === 'parry') return true
  if (msg.kind !== 'attack' || !within(msg.target, 0, pending.targets.length - 1) ||
      !within(msg.count, 1, 100) || !within(msg.bonus, -10000, 10000) || typeof msg.rage !== 'boolean') return false
  const result = check(msg.die, msg.value)
  const hit = result === 'Hit' || result === 'Critical hit'
  return Array.isArray(msg.dice) && msg.dice.length === (hit ? msg.count : 0) &&
    msg.dice.every(n => within(n, 1, 10))
}

export function attackResult(msg) {
  const result = check(msg.die, msg.value)
  const hit = result === 'Hit' || result === 'Critical hit'
  const multiplier = (result === 'Critical hit' ? 2 : 1) * (msg.rage ? 2 : 1)
  const damage = hit ? Math.max(0, msg.dice.reduce((a,b) => a+b, msg.bonus)) * multiplier : 0
  return { result, hit, multiplier, damage }
}

// Only translate built-in browser choices. Custom weapons and skills are player text.
export const weapons = [['Unarmed',1],['Knife',2],['Sword',5],['Pistol',7],['Other',1]]
export function weaponName(msg) {
  return msg.preset === true && (msg.kind === 'parry' ? msg.weapon === 'Action' :
    weapons.some(([name]) => name === msg.weapon)) ? t(msg.weapon) : msg.weapon
}
