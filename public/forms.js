import { t, language } from './i18n.js'

export const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export const btn = (label, action, key = '', style = 'outline') =>
  `<button type="button" class="${style}" data-do="${action}" data-key="${esc(key)}">${esc(label)}</button>`
export const field = (label, key, value = '', required = false) =>
  `<label>${esc(label)}<input name="${key}" value="${esc(value)}" maxlength="120" ${required ? 'required pattern=".*\\S.*"' : ''}></label>`
export const number = (label,key,value,min = 0,max = 2100000,required = true) =>
  `<label>${esc(label)}<input type="number" name="${key}" min="${min}" max="${max}" value="${esc(value)}" ${required ? 'required' : ''}></label>`
export const area = (label,key,value = '') =>
  `<label>${esc(label)}<textarea rows="3" maxlength="16000" name="${key}">${esc(value)}</textarea></label>`
export const tick = (label,key,value = 'yes',checked = false) =>
  `<label class="tick"><input type="checkbox" name="${key}" value="${esc(value)}" ${checked ? 'checked' : ''}>${esc(label)}</label>`
export const select = (label,key,items,selected) =>
  `<label>${esc(label)}<select name="${key}">${items.map(([id,text]) =>
    `<option value="${esc(id)}" ${id === selected ? 'selected' : ''}>${esc(text)}</option>`).join('')}</select></label>`
export const line = (...items) => `<div class="tools">${items.join('')}</div>`
export const columns = (...items) => `<div class="columns">${items.join('')}</div>`
export const lines = text => text.split('\n').map(s => s.trim()).filter(Boolean)
export const time = stamp => new Date(stamp).toLocaleString(language,{dateStyle:'medium',timeStyle:'short'})
export function edit(title,content,submit,accept = t('Save'),setup) {
  const box = document.getElementById('editor')
  if (box.open) box.close()
  box.classList.toggle('preview', !submit)
  box.onclose = () => { if (!box.open) box.replaceChildren() }
  box.innerHTML = `<form><div class="row"><h2>${esc(title)}</h2>
    <button type="button" class="outline" aria-label="${t('Close')}" data-cancel>×</button></div>
    ${content}<p role="alert"></p>${submit ? `<div class="tools"><button>${esc(accept)}</button>
    <button type="button" class="outline" data-cancel>${t('Cancel')}</button></div>` : ''}</form>`
  const form = box.firstElementChild
  box.querySelectorAll('[data-cancel]').forEach(button => button.onclick = () => box.close())
  form.onsubmit = e => {
    e.preventDefault()
    if (!submit || !box.open || form !== box.firstElementChild) return
    const data = new FormData(form)
    try {
      if (submit(Object.fromEntries(data), data, form) !== false && box.firstElementChild === form) box.close()
    } catch (error) { form.querySelector('[role=alert]').textContent = t(error.message) }
  }
  setup?.(form)
  box.showModal()
  box.scrollTop = 0
  return form
}
