import { choiceName, t } from './i18n.js'

const kinds = ['FREE', 'SKILL', 'GROUP', 'INITIATIVE', 'ATTACK', 'PARADE', 'DAMAGE', 'DISADVANTAGE']
const outcomes = ['RESULT', 'SUCCESS', 'FAILURE', 'CRITICAL_SUCCESS', 'CRITICAL_FAILURE', 'TRIGGERED', 'NOT_TRIGGERED']

export function validateRoll(msg, previous) {
  const within = (value, min, max) => Number.isInteger(value) && value >= min && value <= max
  if (msg.id !== previous + 1 || !kinds.includes(msg.kind) || !outcomes.includes(msg.outcome) ||
      typeof msg.name !== 'string' || msg.name.length > 80 || ![6,10,20,100].includes(msg.sides) ||
      !Array.isArray(msg.dice) || !within(msg.dice.length, 1, 100) ||
      !msg.dice.every(n => within(n, 1, msg.sides)) || !within(msg.bonus, -10000, 10100) ||
      ![1,2,4].includes(msg.multiplier) || !Number.isSafeInteger(msg.value) ||
      (msg.target != null && !within(msg.target, 0, 100)) ||
      typeof msg.flash !== 'boolean' || typeof msg.reroll !== 'boolean') return false
  const sum = msg.dice.reduce((a, b) => a + b, 0)
  switch (msg.kind) {
    case 'FREE':
    case 'INITIATIVE':
      return msg.value === sum + msg.bonus && msg.multiplier === 1
    case 'DAMAGE':
      return msg.sides === 10 && msg.value === Math.max(0, sum + msg.bonus) * msg.multiplier
    default:
      return msg.sides === 100 && msg.dice.length === 1 && msg.value === sum && msg.multiplier === 1
  }
}

const names = { FREE:'Free roll', SKILL:'Skill check', GROUP:'Aptitude check', INITIATIVE:'Initiative',
  ATTACK:'Attack roll', PARADE:'Parry', DAMAGE:'Damage roll', DISADVANTAGE:'Disadvantage check' }

export const rollKind = kind => t(names[kind])
export function rollName(msg) {
  if (typeof msg.name === 'function') return msg.name()
  if (!msg.name) return rollKind(msg.kind)
  if (msg.kind === 'FREE') return choiceName(msg.name, ['Free roll'])
  if (msg.kind === 'GROUP') return choiceName(msg.name, ['Action','Knowledge','Social'])
  if (msg.kind === 'PARADE') {
    const [prefix, ...skill] = msg.name.split(': ')
    if (skill.length && choiceName(prefix, ['Parry']) === t('Parry')) {
      return t('Parry') + ' · ' + choiceName(skill.join(': '), ['Action'])
    }
  }
  return msg.name
}

export function formatRoll(msg) {
  const parts = [rollName(msg), msg.dice.length + t('D' + msg.sides), '[' + msg.dice.join(', ') + ']']
  if (msg.bonus) parts.push((msg.bonus > 0 ? '+' : '') + msg.bonus)
  if (msg.multiplier > 1) parts.push('×' + msg.multiplier)
  if (msg.target != null) parts.push(t('Target {0}', msg.target))
  if (msg.outcome !== 'RESULT') parts.push(t(msg.outcome.toLowerCase().replaceAll('_', ' ')))
  if (msg.reroll) parts.push(t(msg.flash ? 'IP reroll' : 'Reroll'))
  return parts.join(' · ')
}
