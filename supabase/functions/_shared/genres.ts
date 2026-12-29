export type RootId =
  | 'funk' | 'rnb_soul' | 'blues' | 'jazz_fusion' | 'city_pop' | 'disco_dance'
  | 'math_rock' | 'post_rock' | 'shoegaze' | 'emo' | 'grunge_alt' | 'indie_rock'
  | 'punk_hardcore' | 'pop_punk' | 'metal_hardrock' | 'power_pop'
  | 'garage_rock' | 'acoustic_folk' | 'bossa_latin' | 'reggae_ska';

export const ROOT_DICTIONARY: Record<RootId, { label: string; aliases: string[] }> = {
  funk:           { label: 'Funk',            aliases: ['funk', 'funk rock', 'neo funk', 'groove'] },
  rnb_soul:       { label: 'R&B・Soul',       aliases: ['rnb', 'r&b', 'rhythm and blues', 'soul', 'neo soul', 'neosoul', 'motown'] },
  blues:          { label: 'Blues',           aliases: ['blues', 'blues rock', 'electric blues', 'modern blues'] },
  jazz_fusion:    { label: 'Jazz・Fusion',    aliases: ['jazz', 'fusion', 'jazz fusion', 'acid jazz', 'jazz rock', 'smooth jazz'] },
  city_pop:       { label: 'City Pop',        aliases: ['city pop', 'citypop', 'aor', 'japanese city pop', 'shibuya-kei'] },
  disco_dance:    { label: 'Disco・Dance',    aliases: ['disco', 'dance rock', 'nu disco', 'dance-punk', 'electro rock'] },
  math_rock:      { label: 'Math Rock',       aliases: ['math rock', 'mathrock', 'tapping', 'progressive rock', 'prog rock'] },
  post_rock:      { label: 'Post-Rock',       aliases: ['post-rock', 'post rock', 'ambient rock', 'instrumental rock'] },
  shoegaze:       { label: 'Shoegaze',        aliases: ['shoegaze', 'dream pop', 'dreampop', 'noise pop'] },
  emo:            { label: 'Emo',             aliases: ['emo', 'midwest emo', 'screamo', 'emo rock'] },
  grunge_alt:     { label: 'Grunge・Alt',     aliases: ['grunge', 'alternative rock', 'alt rock', '90s alternative', 'post-grunge'] },
  indie_rock:     { label: 'Indie Rock',      aliases: ['indie rock', 'indie', 'lo-fi rock', 'noise rock'] },
  punk_hardcore:  { label: 'Punk・Hardcore',  aliases: ['punk', 'punk rock', 'hardcore', 'hardcore punk', 'melodic hardcore', 'post-hardcore'] },
  pop_punk:       { label: 'Pop Punk',        aliases: ['pop punk', 'pop-punk', 'melocore', 'melodic punk', 'skate punk', 'easycore'] },
  metal_hardrock: { label: 'Metal・HR',       aliases: ['metal', 'heavy metal', 'hard rock', 'metalcore', 'djent', 'thrash metal', 'nu metal'] },
  power_pop:      { label: 'Power Pop',       aliases: ['power pop', 'guitar pop', 'britpop', 'indie pop'] },
  garage_rock:    { label: 'Garage・R&R',     aliases: ['garage rock', 'rock and roll', 'classic rock', 'rockabilly', 'surf rock'] },
  acoustic_folk:  { label: 'Acoustic・Folk',  aliases: ['acoustic', 'folk', 'folk rock', 'singer-songwriter', 'fingerstyle', 'unplugged'] },
  bossa_latin:    { label: 'Bossa・Latin',    aliases: ['bossa nova', 'latin', 'latin rock', 'samba', 'flamenco'] },
  reggae_ska:     { label: 'Reggae・Ska',     aliases: ['reggae', 'ska', 'ska punk', 'dub', 'rocksteady'] },
};

// ルーツとしては必ず除外するノイズ・カテゴリ・年代・地域タグ
const EXCLUDED_LASTFM_TAGS = [
  'japanese', 'j-pop', 'jpop', 'j-rock', 'jrock', 'anime', 'anisong', 'vocaloid',
  'seen live', 'favorites', 'favourite', 'awesome', 'love', 'beautiful', 'cool',
  'male vocalists', 'female vocalists', 'under 2000 listeners', 'spotify',
  // 正規表現等で年代タグ（1990s / 2000s / 2010s / 2020s）や 'japan' 系も除外
];
export const rootIds = Object.keys(ROOT_DICTIONARY) as RootId[];
export const categories = ['邦楽ロック', 'J-POP', 'けいおん!', 'アニソン/ボカロ', '洋楽ロック', 'カッティング/ファンク', 'ブルース/R&R', 'R&B/フュージョン', '民謡'];
export const axes = ['picking','fretting','chords','rhythm','lead','expression'] as const;
export type SkillAxis = typeof axes[number];
export const isRoot = (v: unknown): v is RootId => typeof v === 'string' && Object.prototype.hasOwnProperty.call(ROOT_DICTIONARY, v);
export const rootLabel = (id: RootId) => ROOT_DICTIONARY[id].label;
export const legacy: Record<string, RootId[]> = {
  'ファンク':['funk'], 'ブルース/R&R':['blues','garage_rock'], 'R&B/フュージョン':['rnb_soul','jazz_fusion'],
  'ハードロック':['metal_hardrock'], 'メタル':['metal_hardrock'], '民謡':['acoustic_folk'],
  'パンク':['punk_hardcore'], 'グランジ/オルタナ':['grunge_alt'], 'ブルース':['blues'], 'ソウル':['rnb_soul'],
  'フュージョン':['jazz_fusion'], 'ジャズ':['jazz_fusion'], 'シティポップ':['city_pop'],
};
const normalize = (v: string) => v.normalize('NFKC').toLowerCase().replace(/&/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const excluded = new Set(EXCLUDED_LASTFM_TAGS.map(normalize));
const aliases = rootIds.flatMap(id => [id,rootLabel(id),...ROOT_DICTIONARY[id].aliases]
  .map(name => ({ id, key: normalize(name) }))).sort((a,b) => b.key.length-a.key.length);

export type MusicTag = { name: string; count?: number };
export function mapTags(tags: MusicTag[]): RootId[] {
  const scores = new Map<RootId,number>();
  tags.forEach(({name,count}, index) => {
    const key = normalize(name);
    if (!key || excluded.has(key) || /\b(?:19\d\d|20\d\d|\d{2})s?\b|\b(?:japan|japanese|anime|vocaloid|listeners|seen live|favorites?)\b/.test(key)) return;
    const match = aliases.find(a => key === a.key || (' ' + key + ' ').includes(' ' + a.key + ' '));
    const ids = isRoot(name) ? [name] : Object.prototype.hasOwnProperty.call(legacy,name) ? legacy[name] : match ? [match.id] : [];
    for (const id of ids) scores.set(id,(scores.get(id) ?? 0) + (count && count>0 ? count : 1/(index+1)));
  });
  return [...scores.keys()].sort((a,b) => scores.get(b)! - scores.get(a)!).slice(0,3);
}
