import { useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { ROUTE_OPTIONS } from '@/data/songs';
import { relations, type Role, type Growth } from '@/lib/growth';
import { parseRoots } from '@/lib/roots';
import { mapTags, rootIds, rootLabel } from '../../supabase/functions/_shared/genres';
import { RootChoices } from './RootChoices';

export type Manage = (action: string, payload: unknown) => Promise<void>;
const roles: Role[] = ['主', '習得', '必須'];
const blank = (): Record<Role, string[]> => ({ 主: [], 習得: [], 必須: [] });
const normalized = (s: string) => s.normalize('NFKC').toLowerCase().trim();
function matches(data: Growth, input: string) {
  const q = normalized(input);
  const options = data.skills.map((skill) => {
    const names = [skill.name, ...Object.keys(data.aliases).filter((a) => data.aliases[a] === skill.code)].map(
      normalized,
    );
    const rank = Math.max(
      ...names.map((n) =>
        n === q ? 1000 : n.includes(q) ? 500 : [...new Set(q)].filter((c) => n.includes(c)).length,
      ),
    );
    return { skill, rank };
  });
  return options.sort((a, b) => b.rank - a.rank);
}

function TagField({
  role,
  data,
  tags,
  change,
}: {
  role: Role;
  data: Growth;
  tags: string[];
  change: (value: string[]) => void;
}) {
  const [text, setText] = useState('');
  const choices = matches(data, text).filter((v) => !tags.includes(v.skill.code));
  const exact = choices.filter((v) => v.rank === 1000);
  function add(code: string) {
    change([...tags, code]);
    setText('');
  }
  return (
    <div>
      <label>
        {role}スキル
        <input
          placeholder="スキル名で検索"
          value={text}
          required={role === '主' && !tags.length}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (exact.length === 1) add(exact[0].skill.code);
            }
          }}
        />
      </label>
      <div className="g-options">
        {tags.map((code) => (
          <button type="button" aria-pressed key={code} onClick={() => change(tags.filter((t) => t !== code))}>
            {data.skills.find((k) => k.code === code)?.name}
            <X size={15} />
          </button>
        ))}
      </div>
      {text && (
        <>
          <p className="my-1 text-sm text-secondary">
            {exact.length ? '一致する候補' : '未確定の名称です。候補から選んでください。'}
          </p>
          <div className="g-options">
            {choices.slice(0, 5).map(({ skill }) => (
              <button key={skill.code} type="button" onClick={() => add(skill.code)}>
                {skill.name}
              </button>
            ))}
          </div>
        </>
      )}
      <select
        className="mt-1"
        aria-label={role + 'スキルを選択'}
        value=""
        onChange={(e) => {
          if (e.target.value) add(e.target.value);
        }}
      >
        <option value="">一覧から追加</option>
        {choices.map(({ skill }) => (
          <option key={skill.code} value={skill.code}>
            {skill.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export function GrowthAdmin({ growth, manage }: { growth: Growth; manage: Manage }) {
  const actions = ['settings', 'edge', 'override', 'song', 'roots'];
  const [mode, setMode] = useState(0);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  const [edgeId, setEdgeId] = useState(0);
  const [pairId, setPairId] = useState(0);
  const [tags, setTags] = useState(blank);
  const [editSong, setEditSong] = useState(growth.songs[0]);
  const [roots, setRoots] = useState<string[]>([]);
  const canonical = growth.songs[0]?.is_etude != null;
  const supportsRootEdit = Array.isArray(growth.songs[0]?.roots);
  const choices = rootIds.map(rootLabel);
  function selectSong(song: Growth['songs'][number]) {
    setEditSong(song);
    setRoots(mapTags(parseRoots(song.roots).map(name=>({name}))).map(rootLabel));
    setNotice('');
  }
  const edge = growth.edges[edgeId],
    pair = growth.links[pairId],
    cfg = growth.config;
  const name = (code: string) => growth.skills.find((k) => k.code === code)?.name;
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pending) return;
    const form = e.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const names = canonical ? roots.map(name=>rootIds.find(id=>rootLabel(id)===name)!) : roots;
    let payload: unknown = values;
    if (mode === 0) {
      const weights = cfg.weights.map((_, i) => Number(values['w' + i]));
      if (weights.reduce((a, b) => a + b, 0) !== 100) {
        setNotice('推薦配点は合計100にしてください');
        return;
      }
      const rates = [0, ...[1, 2, 3].map((i) => Number(values['r' + i])), 100];
      if (rates[1] > rates[2] || rates[2] > rates[3]) {
        setNotice('習得度に合わせて係数を昇順にしてください');
        return;
      }
      payload = { ...values, weights, rates };
    } else if (mode === 1) {
      payload = { ...edge, ...values, is_active: values.active === 'on' };
    } else if (mode === 2) {
      if (
        pair.xp_override !== null &&
        String(pair.xp_override) !== values.xp &&
        !window.confirm('手動設定のXPを変更しますか？')
      )
        return;
      payload = {
        ...pair,
        previous: pair.xp_override,
        xp_override: values.xp || null,
        required_level: values.level || null,
      };
    } else {
      if (!names.length) {
        setNotice('ルーツを1つ以上選択または入力してください');
        return;
      }
      if (mode === 4) {
        payload = { song_id: editSong.song_id, previous: editSong.roots, roots: names };
      } else if (
        !tags.主.length ||
        Array.from(form.querySelectorAll<HTMLInputElement>('input:not([name])')).some((i) => i.value.trim())
      ) {
        setNotice('入力中のスキルを選択するか、検索欄を空にしてください');
        return;
      } else {
        // Older servers accept only text. Never send a stringified JSON array to them.
        payload = { ...values, tags, roots: supportsRootEdit ? names : names.join('|') };
      }
    }
    setPending(true);
    try {
      await manage(actions[mode], payload);
      setNotice(mode === 3 ? '曲を追加しました' : mode === 4 ? 'ルーツを保存しました' : '設定を保存しました');
      if (mode === 3) {
        form.reset();
        setTags(blank());
        setRoots([]);
      } else if (mode === 4) {
        setEditSong({ ...editSong, roots: names });
      }
    } catch (error) {
      setNotice((error as Error)?.message === 'Stale roots'
        ? '別の変更が保存されています。画面を再読み込みして確認してください。'
        : '保存できませんでした。入力値・重複・通信状態を確認してください。');
    } finally {
      setPending(false);
    }
  };
  const num = (label: string, field: string, value: number | null, max = 10000, min = 0, optional = false) => (
    <label key={field}>
      {label}
      <input
        name={field}
        type="number"
        min={min}
        max={max}
        defaultValue={value ?? ''}
        required={!optional}
        placeholder={optional ? '自動' : undefined}
      />
    </label>
  );
  return (
    <section>
      <h2>スキル管理</h2>
      <div className="g-options g-admin-tabs my-3">
        {['配点', '関係', '個別設定', '楽曲追加', 'ルーツ編集'].map((label, i) => (
          <button
            key={label}
            disabled={pending || (i === 4 && !supportsRootEdit)}
            title={i === 4 && !supportsRootEdit ? '既存曲の編集にはDBの更新が必要です' : undefined}
            aria-pressed={mode === i}
            onClick={() => {
              if (mode === i) return;
              if (i === 4) selectSong(growth.songs[0]);
              if (i === 3) {
                setRoots([]);
                setTags(blank());
              }
              setMode(i);
              setNotice('');
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <form key={mode} className="g-admin" onSubmit={submit}>
        {mode === 0 && (
          <>
            <h3>基礎XP</h3>
            <div className="g-fields">
              {num('主', 'main_xp', cfg.main_xp)}
              {num('習得', 'learn_xp', cfg.learn_xp)}
              {num('必須', 'required_xp', cfg.required_xp)}
            </div>
            <h3>習得度の係数（%）</h3>
            <div className="g-fields">
              {['経験', '低速', '原速'].map((name, i) => num(name, 'r' + (i + 1), cfg.rates[i + 1], 100, 1))}
            </div>
            {num('確認済みに必要な安定曲数', 'stable_count', cfg.stable_count, 20, 2)}
            <h3>推薦配点（合計100）</h3>
            <div className="g-fields">
              {['必須スキル', 'レベル適合', '新しい技術', '適性', 'カテゴリ・ルーツ', '定番度'].slice(0,cfg.weights.length).map((k, i) =>
                num(k, 'w' + i, cfg.weights[i], 100),
              )}
            </div>
          </>
        )}
        {mode === 1 && (
          <>
            <select value={edgeId} aria-label="関係を選択" onChange={(e) => setEdgeId(Number(e.target.value))}>
              {growth.edges.map((e, i) => (
                <option key={i} value={i}>
                  {e.source} {name(e.src)} → {name(e.dst)}
                </option>
              ))}
            </select>
            <div key={edgeId} className="space-y-3">
              <label>
                関係の種類
                <select name="relation" defaultValue={edge.relation}>
                  {Object.entries(relations).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              {num('重み', 'weight', edge.weight, 10, 1)}
              <label>
                <input type="checkbox" name="active" defaultChecked={edge.is_active} /> 有効
              </label>
            </div>
          </>
        )}
        {mode === 2 && (
          <>
            <select value={pairId} aria-label="楽曲とスキル" onChange={(e) => setPairId(Number(e.target.value))}>
              {growth.links.map((l, i) => (
                <option key={i} value={i}>
                  {l.song_id}. {growth.songs.find((s) => s.song_id === l.song_id)?.title} / {name(l.code)}
                </option>
              ))}
            </select>
            <div key={pairId} className="g-fields">
              {num('要求Lv.', 'level', pair.required_level, 8, 1, true)}
              {num('手動XP', 'xp', pair.xp_override, 10000, 0, true)}
            </div>
          </>
        )}
        {mode === 3 && (
          <>
            <label>
              曲名
              <input name="title" maxLength={160} required />
            </label>
            <label>
              アーティスト
              <input name="artist" maxLength={160} required />
            </label>
            <div className="g-fields">
              {num('演奏難易度', 'difficulty', 1, 8, 1)}
              {num('エチュード適性', 'aptitude', 3, 5, 1)}
              {num('ジャンル定番度', 'standard_score', 3, 5, 1)}
            </div>
            <label>
              カテゴリ
              <select name="genre">
                {ROUTE_OPTIONS.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
          </>
        )}
        {mode === 4 && (
          <label className="min-w-0">
            楽曲を選択
            <select
              value={editSong.song_id}
              disabled={pending}
              onChange={(e) => selectSong(growth.songs[e.currentTarget.selectedIndex])}
            >
              {growth.songs.map((s) => (
                <option key={s.song_id} value={s.song_id}>{s.song_id}. {s.title} / {s.artist}</option>
              ))}
            </select>
          </label>
        )}
        {(mode === 3 || mode === 4) && (
          <fieldset className="card min-w-0" disabled={pending}>
            <RootChoices
              choices={choices}
              selected={roots}
              max={3}
              hint="1〜3つ選択"
              onChange={(names) => { setRoots(names); setNotice(''); }}
            />
          </fieldset>
        )}
        {mode === 3 && roles.map((role) => (
          <TagField
            key={role}
            role={role}
            data={growth}
            tags={tags[role]}
            change={(v) => setTags({ ...tags, [role]: v })}
          />
        ))}
        <button className="g-control primary w-full" disabled={pending}>
          {pending ? '保存中…' : mode === 3 ? '楽曲を登録' : mode === 4 ? 'ルーツを保存' : '設定を保存'}
        </button>
        {notice && <p role="status">{notice}</p>}
      </form>
    </section>
  );
}
