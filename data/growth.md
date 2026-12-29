# Guitar Quest スキル統合

## 初回統合時の記録

ベースは guitar-quest-react の 3104fb8。GitHub Pages と本番DBには未反映。Gig Quest のコードや既存の共有テーブル定義は変更しない。初回照合は公開版ソースの data/songs.csv から生成した曲と Guitar_Quest_Skills.xlsx の全8シートが対象。本番DBに別の手動マスターがないか、実行前にプロジェクト管理者が確認する。

- song-match.csv: No.を文字列にそろえ、曲名とアーティストを比較。99件一致、不一致0件。アプリ内部はこれまでの数値No.を保持。
- skill-match.csv: 曲ごとに別名を正規化し、スキルID・名称・4分類・役割を照合。327件一致、不一致0件。重複役割をまとめて1行に保持。
- スキル79、関係81、用語対応68。Excelの自己評価・獲得XPは取り込まない。既存の67項目のCSVはDB未接続時だけに使う。
- Excelの分類とは別に、表示グループをスキルIDから割り当てた。説明・個別アイコン・各技術の要求Lv.は元表にないため未設定。

## 導入手順

1. 対象は既存の profiles と practice_posts がある Guitar Quest の Supabase。対象プロジェクト、バックアップと復元手順を確認し、まず検証用DBで実行する。gq_ から始まる同名オブジェクトが既にあれば新規導入を止める。
2. 新規導入用の Guitar_Quest_install.sql にはスキル統合、初期マスター、ルーツ複数登録、記録ライブラリの4本を1トランザクションで収録する。既存のスキル統合済みDBには[記録ライブラリ](library.md)の未適用の差分だけを適用し、初期マスターは再投入しない。CLIとSQL Editorで二重適用しない。
3. 結果が songs 99、skills 79、edges 81、song_skills 327 であることを確認する。管理者登録は自動では行わない。管理者本人の Authentication ユーザーUUIDを確認し、次のSQLの文字列をそのUUIDに置換して管理者が実行する。公開名やメールアドレスを使わない。

```sql
insert into public.gq_admins (user_id)
values ('管理者本人のUUID'::uuid) on conflict do nothing;
```

4. テスト用ユーザー2名で非公開記録の分離、共有、削除、管理者以外の更新拒否を実機確認した後に、feature/skill-progression を main に取り込み、GitHub Pages のビルドを確認する。管理画面はクエスト右上の設定アイコン。一般ユーザーには表示されない。
5. 初回に旧記録の案内が出たら、自分の端末データの場合のみ引き継ぐ。従来の共通キーは削除・上書きせず、以後はユーザーごとに保存。共有端末の旧記録は本人を特定できないため、所有者確認が必要。旧記録をサーバーに自動転送しない。

## 変更箇所

- supabase/migrations/20261226050100_gq_growth.sql: 新規テーブル、RLS、本人用集計ビュー、書き込み・管理用関数。gq_user_song_skills は各ユーザー・曲・技術の最新評価だけを返す。gq_user_skills は集計値を計算する。
- supabase/migrations/20261226050200_gq_seed.sql: 初期マスター。既存No.と自動採番の開始位置100を分離。配点と手動XPを上書きしない。新曲は管理画面で登録する。
- `supabase/migrations/20261230010000_gq_song_roots.sql` でルーツを複数登録できるようにする。既存曲の更新は管理者に限り、保存元のルーツが変わっていれば再読み込みを促す。検証用DBでは適用後に `supabase/tests/song_roots.sql` で読み書きと権限を確認する。
- src/App.tsx、lib/quest.ts、lib/useGrowth.ts、lib/growth.ts: ユーザー分離、データ取得、推薦と集計表示。旧達成状況と手動値を新しい技術Lv.やXPに変換しない。
- src/components/LogSessionModal.tsx、HistoryTab.tsx、StatsBar.tsx: 任意入力、習得確認、編集・削除、技術の一覧。時間は重点選択の数で等分し、小数第6位まで切り捨て。技術の確認だけでは時間は加えない。
- QuestHub.tsx、QuestTab.tsx、SkillTree.tsx、GrowthAdmin.tsx、src/index.css: 3サブタブ、推薦、ツリー、管理画面。演奏技術だけにLv.を付与。原速以上の最高難度と、安定した曲のうち上から指定曲数目の難度を別表示。復習は習得曲および7日以上前に取り組んだ技術を優先。ライブ曲はNo.または一意に一致する曲名とアーティストを使用。
- ProfileModal.tsx、GrowthProfile.tsx、TimelineTab.tsx: 公開対象に選択された項目だけをスナップショットとして公開。メモや実績は既定で非公開。共有を選択した練習や成長カードのみ既存SNSへ投稿。Gig Questでは成長カードはテキスト投稿として読める。
- scripts/import-skill-seed.mjs、test-growth-db.mjs、package-growth.mjs: 照合、SQL生成、PostgreSQLテスト、導入ファイル作成。元Excelや個人データはリポジトリに含めない。

## 再検証

Node 24を使用。Excel再読込には別の作業ディレクトリにある @oai/artifact-tool、テストには @electric-sql/pglite 0.3.14 を使用する。アプリの実行時依存には追加しない。

```sh
npm run data:check
npm run data:build
node scripts/import-skill-seed.mjs /path/to/Guitar_Quest_Skills.xlsx /path/to/artifact-tool-workspace
node --test scripts/roots.test.mjs scripts/library.test.mjs scripts/challenge.test.mjs
node scripts/test-growth-db.mjs /path/to/pglite-workspace
npm run typecheck
npm run lint
npm run build
node scripts/package-growth.mjs /path/to/output
```

テスト用PostgreSQLで初期シード2回、重複保存、40→70XP、減点、編集・削除、時間配分、必須のみの技術Lv.除外、複数曲の確認、スタイル制限、権限分離、公開取り消し、手動配点保護、楽曲追加と推薦の変化を確認。ブラウザーはテスト用認証とDBで確認。実際のSupabase認証、外部サービス、実機のマルチタッチ、実運用規模の負荷は未検証。

## 制限と切り戻し

- 既存のライブ、週の課題、習得済み曲チェック、端末内の旧記録は端末別。新しい練習記録・評価はDB接続時にSupabaseへ保存。未接続時の端末保存分は自動同期しない。
- 旧データから過去の重点技術や習得日を推測しない。過去の公開投稿を非公開には変更しない。プロフィールの公開内容は本人の更新時だけ変わる。フォロー機能は対象外。
- 導入SQLの途中失敗時はトランザクションをロールバックし、原因を確認する。適用済みなら旧版のフロントエンド（3104fb8）を再デプロイして新機能を停止する。gq_ テーブル、旧記録、認証情報は削除しない。旧版では新しい非公開記録は表示されない。再開時は既存テーブルを再利用する。
