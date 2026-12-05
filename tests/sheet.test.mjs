// The Google Sheet round trip: content → tabs → content must change nothing, and edits must be picked up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toTabs, applyTabs } from '../scripts/lib/sheet.mjs';

test('sheet round trip changes nothing', () => {
  const { changed, warnings } = applyTabs(toTabs().filter((t) => t.kind !== 'help'));
  assert.deepEqual(changed, []);
  assert.deepEqual(warnings, []);
});

test('sheet edits are picked up (dry run)', () => {
  const tabs = toTabs().filter((t) => t.kind !== 'help');
  const b = tabs.find((t) => t.id === 'builder');
  const h = b.rows.findIndex((r) => String(r[0]).startsWith('State'));
  b.rows[h + 1][b.rows[h].indexOf('Belief')] = 'A new belief.';
  tabs.find((t) => t.title === 'Site').rows.find((r) => r[0] === 'subline')[1] = 'Changed.';
  const { changed, log } = applyTabs(tabs);
  assert.deepEqual(changed.sort(), ['content/facets/builder.yaml', 'content/site.yaml']);
  assert.ok(log.some((l) => l.includes('belief')));
});
