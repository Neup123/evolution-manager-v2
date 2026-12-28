import { readFileSync } from 'node:fs';

const read = name => JSON.parse(readFileSync(new URL(`../src/translate/languages/${name}.json`, import.meta.url), 'utf8'));
const flatten = (value, prefix = '', result = {}) => {
  for (const [key, item] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (item && typeof item === 'object' && !Array.isArray(item)) flatten(item, path, result);
    else result[path] = item;
  }
  return result;
};
const english = flatten(read('en-US'));
const inventory = {};
for (const language of ['he', 'el']) {
  const translated = flatten(read(language));
  const missing = Object.keys(english).filter(key => !(key in translated)).sort();
  const areas = {};
  for (const key of missing) (areas[key.split('.')[0]] ??= []).push(key);
  inventory[language] = { total: missing.length, areas };
}
process.stdout.write(JSON.stringify(inventory, null, 2) + '\n');
