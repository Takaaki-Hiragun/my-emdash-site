# EmDash Blog Template (Cloudflare)

A clean, minimal blog built with [EmDash](https://github.com/emdash-cms/emdash) and deployed on Cloudflare Workers with D1 and R2.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/emdash-cms/templates/tree/main/blog-cloudflare)

![Blog template homepage](https://raw.githubusercontent.com/emdash-cms/emdash/main/assets/templates/blog/latest/homepage-light-desktop.jpg)

## What's Included

- Featured post hero on the homepage
- Post archive with reading time estimates
- Category and tag archives
- Full-text search
- RSS feed
- SEO metadata and JSON-LD
- Dark/light mode

## Pages

| Page | Route |
|---|---|
| Homepage | `/` |
| All posts | `/posts` |
| Single post | `/posts/:slug` |
| Category archive | `/category/:slug` |
| Tag archive | `/tag/:slug` |
| Search | `/search` |
| Static pages | `/pages/:slug` |
| 404 | fallback |

## Screenshots

| | Desktop | Mobile |
|---|---|---|
| Light | ![homepage light desktop](https://raw.githubusercontent.com/emdash-cms/emdash/main/assets/templates/blog/latest/homepage-light-desktop.jpg) | ![homepage light mobile](https://raw.githubusercontent.com/emdash-cms/emdash/main/assets/templates/blog/latest/homepage-light-mobile.jpg) |
| Dark | ![homepage dark desktop](https://raw.githubusercontent.com/emdash-cms/emdash/main/assets/templates/blog/latest/homepage-dark-desktop.jpg) | ![homepage dark mobile](https://raw.githubusercontent.com/emdash-cms/emdash/main/assets/templates/blog/latest/homepage-dark-mobile.jpg) |

## Infrastructure

- **Runtime:** Cloudflare Workers
- **Database:** D1
- **Storage:** R2
- **Framework:** Astro with `@astrojs/cloudflare`

## Local Development

```bash
pnpm install
pnpm dev
```

Open http://localhost:4321/_emdash/admin and complete the setup wizard. EmDash runs database migrations and applies the blog seed during setup. The site is available at http://localhost:4321.

## Deploying

```bash
pnpm wrangler login
pnpm deploy
```

The first deployment provisions the named D1 database and R2 bucket from `wrangler.jsonc`. See [Deploy to Cloudflare](https://docs.emdashcms.com/deployment/cloudflare/) for production setup, or use the deploy button above.

## EmDash 本体の更新

[GitHub Actions の EmDash update](https://github.com/Takaaki-Hiragun/my-emdash-site/actions/workflows/emdash-update.yml) は毎週月曜 9:23（日本時間）に安定版を確認します。`Run workflow` からも実行できます。更新候補を作成すると、型チェックとビルドの結果、更新差分 `emdash-update.patch`、リリース内容と追加マイグレーションを記載した `UPGRADE.md` を確認できます。成果物の保存期間は 14 日です。

1. 更新候補を適用する前に、実行結果の型チェックとビルド、および `UPGRADE.md` を確認します。チェックが失敗した場合も成果物から内容を確認できます。
2. 最新の `main` から作成した作業ブランチで、ダウンロードした差分を `git apply --check /path/to/emdash-update.patch` で確認し、`git apply /path/to/emdash-update.patch` で適用します。差分が適用できない場合は最新の `main` でワークフローを再実行します。
3. `pnpm install --frozen-lockfile` を実行し、`UPGRADE.md` に記載のサイト固有の対応と対象データベースのマイグレーション状況を確認します。
4. EmDash 本体の更新ごとに、マイグレーション適用・更新版の起動・デプロイより先に、以下の更新前バックアップを取得して検証します。[EmDash 公式の更新手順](https://docs.emdashcms.com/deployment/updating/)

`wrangler.jsonc` では Cloudflare のプレビューと公開サイトに同じ D1 と R2 を指定しています。更新ブランチをプッシュする前に、Cloudflare のプレビュービルド設定と接続先を確認してください。[Cloudflare Workers のプレビュービルド設定](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)

### 更新前バックアップ

1. 本番ヘルスチェック `/_emdash/api/health` で更新前の EmDash バージョンを確認します。DB 名・UUID、取得日時（タイムゾーン付き）、稼働中の Worker バージョンを記録します。同じ作業時間帯に以下の3点を保存します。
   - **D1 の SQL ダンプ** — 本番 D1 のテーブル定義・データ・索引・トリガーを SQL で取得します。FTS5 がある場合は、EmDash 公式のテーブル指定手順に従い、再構築可能な検索索引と Cloudflare 内部テーブルを除きます。別のローカル SQLite に読み込み、対象テーブル、`PRAGMA integrity_check`、`PRAGMA foreign_key_check`、SQL の SHA-256、D1 の文長制限を確認します。
   - **D1 Time Travel** — `pnpm exec wrangler d1 time-travel info my-emdash-site --json` で本番 D1 のブックマークを保存し、空でないことを確認します。
   - **R2** — `my-emdash-media` の全オブジェクトの実体と、元のキー・サイズ・コンテンツタイプなどのメタデータを保存します。全件のサイズとチェックサムを照合します。
2. 取得日時とバージョンを名前に含め、アクセス制限のあるリポジトリ外の保管先に保存します。バックアップ本体・復元用の鍵・ブックマークは GitHub にコミットしたり、Actions の成果物に含めたりしません。暗号化設定を使用している場合は、対応する鍵の履歴を別のシークレット保管先で管理します。
3. 3点の取得と検証を終えてから、確認済みの本番 D1 にマイグレーションを適用し、同じビルドをデプロイします。[EmDash 公式のバックアップと復元手順](https://docs.emdashcms.com/guides/backups/)

## See Also

- [Node.js variant](../blog) -- same template using SQLite and local file storage
- [All templates](../)
- [EmDash documentation](https://docs.emdashcms.com/)
