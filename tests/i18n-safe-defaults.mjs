import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = await mkdtemp(join(tmpdir(), 'evo-i18n-'));
try {
  const outfile = join(dir, 'i18n.mjs');
  await build({ entryPoints: ['src/translate/i18n.ts'], outfile, bundle: true, platform: 'node', format: 'esm', logLevel: 'silent' });
  globalThis.localStorage = { getItem() { throw new Error('storage unavailable'); } };
  const { default: i18n } = await import(pathToFileURL(outfile));
  await i18n.init();
  assert.equal(i18n.language, 'en-US');
  i18n.addResource('en-US', 'translation', 'syntheticFallback', 'English fallback');
  for (const locale of ['he', 'el']) {
    i18n.addResource(locale, 'translation', 'syntheticFallback', '');
    await i18n.changeLanguage(locale);
    assert.equal(i18n.t('syntheticFallback'), 'English fallback');
    assert.equal(i18n.dir(), locale === 'he' ? 'rtl' : 'ltr');
  }
  console.log('i18n safe defaults smoke passed');
} finally { await rm(dir, { recursive: true, force: true }); }
