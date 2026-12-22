import { t } from './i18n.js'

// Keep the two original dice source values readable in existing books and backups.
const modes = [
  ['manual', 'Free play', 'Roll physical dice, work out damage and manage turns yourself. Keep notes and track NPC HP here.'],
  ['physical', 'Guided play', 'Enter physical rolls. Master Mind calculates initiative, hits and damage. You choose the turn and target.'],
  ['digital', 'Connected play', 'Invite phones or browsers. Roll digitally by default, with physical dice and paper seats available.']
]

export const modeIds = modes.map(([key]) => key)
export function modeName(key) {
  const index = modeIds.indexOf(key)
  return (index + 1) + ' · ' + t(modes[index][1])
}

export function modeOptions(current) {
  return `<fieldset class="modes">
    <legend>${t('Game mode')}</legend>
    <div>${modes.map(([key, name, description], i) => `
      <label>
        <input type="radio" name="source" value="${key}" ${key === current ? 'checked' : ''}>
        <span><strong>${i+1} · ${t(name)}</strong><small>${t(description)}</small></span>
      </label>`).join('')}
    </div></fieldset>`
}
