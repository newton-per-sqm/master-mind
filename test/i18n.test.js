import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { de } from '../public/de.js'
import { preferredLanguage } from '../public/i18n.js'

test('language preference, regional variants and English fallback', () => {
  assert.equal(preferredLanguage(['de-DE'], 'en'), 'en')
  assert.equal(preferredLanguage(['en-GB'], 'de'), 'de')
  assert.equal(preferredLanguage(['fr', 'de-CH', 'en-US'], 'invalid'), 'de')
  assert.equal(preferredLanguage(['EN-us', 'de']), 'en')
  assert.equal(preferredLanguage(['it-IT']), 'en')
  assert.equal(preferredLanguage([]), 'en')
})

test('translated strings preserve substitutions and cover static labels and errors', async () => {
  const tokens = value => (value.match(/\{\d+\}/g) || []).sort()
  for (const [key, value] of Object.entries(de)) {
    assert.ok(value.trim(), key)
    assert.deepEqual(tokens(value), tokens(key), key)
  }
  const root = new URL('../public/', import.meta.url)
  const html = await readFile(new URL('index.html', root), 'utf8')
  for (const [,text] of html.matchAll(/data-i18n>([^<]+)</g)) {
    assert.ok(Object.hasOwn(de, text.replaceAll('&amp;', '&')), text)
  }
  for (const file of await readdir(root)) {
    if (!file.endsWith('.js')) continue
    const code = await readFile(new URL(file, root), 'utf8')
    for (const [,key] of code.matchAll(/\b(?:t|Error|this\.end|this\.state)\('([^']+)'(?=[,)])/g)) {
      assert.ok(Object.hasOwn(de, key), file + ' · ' + key)
    }
  }
})
