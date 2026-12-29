import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRoots, addRoots, matchesRoots } from '../src/lib/roots.ts';
import { catalog } from '../src/lib/growth.ts';
import { GENERATED_SONGS } from '../src/data/generatedSongs.ts';

test('既存の複合ジャンルは1つのまま、CSVの縦棒だけで複数に分ける', () => {
  assert.deepEqual(parseRoots('R&B/フュージョン'), ['R&B/フュージョン']);
  assert.deepEqual(parseRoots('ファンク|R&B｜ブルース/R&R|Neo Soul'), ['ファンク', 'R&B', 'ブルース/R&R', 'Neo Soul']);
  assert.deepEqual(parseRoots(' |　｜ '), []);
  assert.ok(GENERATED_SONGS.every((s) => Array.isArray(s.ルーツ) && s.ルーツ.length && typeof s.推奨ルート === 'string'));
});

test('候補の表記と選択順を保ち、重複・空欄を除く', () => {
  assert.deepEqual(
    addRoots(['ファンク'], 'Ｒ＆Ｂ、ﾌｧﾝｸ,  neo   soul ，  r&b、ジャズ、', ['R&B', 'ファンク', 'Neo Soul']),
    ['ファンク', 'R&B', 'Neo Soul', 'ジャズ'],
  );
  assert.deepEqual(addRoots([], '  、 , ', []), []);
});

test('旧形式と移行後のどちらでもルーツ以外の曲情報は変わらない', () => {
  const row = { song_id: 101, title: 'テスト', artist: 'テスト', genre: 'J-POP', difficulty: 4 };
  const make = (roots) => catalog({ songs: [{ ...row, roots }], skills: [], links: [] })[0];
  const old = make('R&B/フュージョン');
  assert.deepEqual(old.ルーツ, ['R&B/フュージョン']);
  assert.deepEqual(make(['R&B/フュージョン']), old);
  assert.deepEqual(make('ファンク|R&B'), make(['ファンク', 'R&B']));
  assert.deepEqual(make(['ファンク', 'R&B']), { ...old, roots: ['funk', 'rnb_soul'], ルーツ: ['ファンク', 'R&B'] });
});

test('絞り込みは完全一致のいずれか。未選択なら全件', () => {
  const roots = ['ファンク', 'R&B'];
  assert.ok(matchesRoots(roots, []));
  assert.ok(matchesRoots(roots, ['ジャズ', 'ｒ＆ｂ']));
  assert.ok(!matchesRoots(roots, ['ジャズ', 'R&B/フュージョン']));
  assert.ok(!matchesRoots(['R&B/フュージョン'], ['R&B']));
});
