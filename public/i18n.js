import { de } from './de.js'

const preference = 'master-mind.language'
const supported = value => value === 'de' || value === 'en'
export let language = 'en'

export function preferredLanguage(languages, saved) {
  if (supported(saved)) return saved
  return languages.map(tag => tag.toLowerCase().split('-')[0]).find(supported) ?? 'en'
}

// English messages are the keys. Substitutions are plain text, never HTML.
export function t(key, ...values) {
  const pattern = language === 'de' && Object.hasOwn(de, key) ? de[key] : key
  return values.length ? pattern.replace(/\{(\d+)\}/g, (_, i) => values[i]) : pattern
}

// Hero Dossier sends a few built-in roll names in the sender's language.
export function choiceName(value, keys) {
  const match = keys.find(key => key === value || de[key] === value)
  return match ? t(match) : value
}

// Browser errors may include a URL, a parser excerpt or untranslated engine details.
export function knownError(error, fallback) {
  return Object.hasOwn(de, error?.message) ? error.message : fallback
}

// Only bind UI text. Names, adventure text and other player input are never scanned.
// Removed seats and old roll entries can be garbage collected with their bindings.
const bindings = new WeakMap()
export function label(node, key, ...values) {
  const render = typeof key === 'function' ? key : () => t(key, ...values)
  bindings.set(node, render)
  node.dataset.localized = ''
  node.textContent = render()
}

export function localize(root) {
  for (const node of root.querySelectorAll('[data-i18n]')) label(node, node.textContent)
}

export function initLanguage(refresh) {
  let saved
  try { saved = localStorage.getItem(preference) } catch { /* Storage can be disabled. */ }
  language = preferredLanguage(navigator.languages?.length ? navigator.languages : [navigator.language], saved)
  const picker = document.getElementById('language')
  const name = document.getElementById('name')
  picker.value = language
  function update() {
    document.documentElement.lang = language
    picker.setAttribute('aria-label', t('Language'))
    document.getElementById('tabs').setAttribute('aria-label', t('Table views'))
    document.getElementById('qr').setAttribute('aria-label', t('Invitation QR code'))
    if (!name.form.hidden) name.defaultValue = t('Browser guest')
  }
  update()
  localize(document)
  document.addEventListener('invalid', showValidation, true)
  document.addEventListener('input', event => {
    const form = event.target.form
    form?.querySelectorAll('.validation').forEach(node => node.remove())
  })
  picker.onchange = () => {
    language = picker.value
    try { localStorage.setItem(preference, language) } catch { /* Still switch this tab. */ }
    update()
    for (const node of document.querySelectorAll('[data-localized]')) node.textContent = bindings.get(node)()
    refresh()
  }
}

// Native validation bubbles follow the browser language even after a manual switch.
// Keep native constraints, but show the first problem in the selected UI language.
function showValidation(event) {
  const field = event.target
  if (!(field instanceof HTMLInputElement) || !field.form) return
  event.preventDefault()
  const form = field.form
  if (form.querySelector('input:invalid') !== field) return
  form.querySelector('.validation')?.remove()
  const message = document.createElement('small')
  message.className = 'validation'
  message.setAttribute('role','alert')
  const state = field.validity
  if (state.rangeUnderflow || state.rangeOverflow) label(message, 'Enter a value from {0} to {1}.', field.min, field.max)
  else if (state.badInput || state.stepMismatch) label(message, 'Enter a whole number.')
  else label(message, 'Fill in this field.')
  field.after(message)
  field.focus()
}
