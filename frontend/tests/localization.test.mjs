import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

const directory = new URL('../src/i18n/', import.meta.url)

function dictionaryShape(file) {
  const dictionary = JSON.parse(readFileSync(new URL(file, directory), 'utf8'))
  const shape = {}
  for (const [group, messages] of Object.entries(dictionary)) {
    for (const [key, text] of Object.entries(messages)) {
      assert.ok(text.trim(), `Empty translation in ${file}: ${group}.${key}`)
      shape[`${group}.${key}`] = (text.match(/{{[^}]+}}|<[^>]+>/g) ?? []).sort()
    }
  }
  return shape
}

test('UI dictionaries have matching keys, variables and component tags', () => {
  const reference = dictionaryShape('ru.json')
  for (const file of readdirSync(directory)) {
    if (file.endsWith('.json') && file !== 'ru.json') {
      assert.deepEqual(dictionaryShape(file), reference, file)
    }
  }
})
