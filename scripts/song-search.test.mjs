import test from 'node:test';
import assert from 'node:assert/strict';
import { activeFilters, defaultFilters, levels, searchSongs } from '../src/lib/songSearch.ts';

const song = {
  No: 1, isEtude: true, title: '春のうた', artist: 'Sample Band', category: '邦楽ロック',
  ルーツ: ['ファンク'], roots: ['funk', 'blues'], difficulty: 3, analysisState: 'ready',
  主スキル: 'カッティング', 習得スキル: 'リズム', 必須スキル: 'ミュート', skillIds: ['SK1'],
};
const songs = [
  song,
  { ...song, No: 2, title: 'Jazz', category: '洋楽', difficulty: 4, roots: ['jazz_fusion'], ルーツ: [], skillIds: ['SK2'] },
  { ...song, No: 3, isEtude: false, difficulty: 8, title: 'Live only' },
  { ...song, No: 4, isEtude: false, difficulty: 1, title: 'New', analysisState: 'pending' },
];
const find = (q, patch = {}) => searchSongs(songs, q, { ...defaultFilters, ...patch }, [1]).map(s => s.No);

test('search defaults to curated tracks and only broadens on explicit scope change', () => {
  assert.deepEqual(find(''), [1, 2]);
  assert.deepEqual(find('live'), []);
  assert.deepEqual(find('ＬＩＶＥ only', { allSongs: true }), [3]);
  assert.deepEqual(find('  かってぃんぐ　FUNK sample '), [1]);
  assert.deepEqual(find('みゅーと りずむ 洋楽'), [2]);
  assert.deepEqual(find('ファンク', { hideCompleted: true }), []);
});

test('level boundaries, root alternatives, category and skills combine without mixing exact skills', () => {
  assert.deepEqual(find('', { level: levels[0], allSongs: true }), [1]);
  assert.deepEqual(find('', { level: levels[1] }), [2]);
  assert.deepEqual(find('', { level: levels[2], allSongs: true }), [3]);
  assert.deepEqual(find('', { roots: ['Funk', 'Jazz・Fusion'], category: '洋楽' }), [2]);
  assert.deepEqual(find('', { skill: { key: 'SK1', label: 'カッティング' } }), [1]);
  assert.deepEqual(find('', { skill: { key: 'cutting', keywords: ['カッティング'] } }), [1, 2]);
});

test('each active filter including each root can be removed independently', () => {
  let filters = { allSongs: true, level: levels[0], skill: { key: 'SK1', label: 'テスト' },
    category: '邦楽ロック', roots: ['Funk', 'Blues'], hideCompleted: true };
  assert.equal(activeFilters(filters).length, 7);
  const root = activeFilters(filters).find(c => c.label.includes('Funk'));
  filters = { ...filters, ...root.clear };
  assert.deepEqual(filters.roots, ['Blues']);
  for (let i = 6; i > 0; --i) {
    const chips = activeFilters(filters);
    assert.equal(chips.length, i);
    filters = { ...filters, ...chips[0].clear };
  }
  assert.deepEqual(activeFilters(filters), []);
  assert.deepEqual(find('', filters), [1, 2]);
});
