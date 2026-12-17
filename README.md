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
3. `pnpm install --frozen-lockfile` を実行し、`UPGRADE.md` に記載のサイト固有の対応と対象データベースのマイグレーション状況を確認します。バックアップが必要な場合は、デプロイや更新後のサイト起動より先に復元点を取得します。[EmDash 公式の更新手順](https://docs.emdashcms.com/deployment/updating/)

`wrangler.jsonc` では Cloudflare のプレビューと公開サイトに同じ D1 と R2 を指定しています。更新ブランチをプッシュする前に、Cloudflare のプレビュービルド設定と接続先を確認してください。[Cloudflare Workers のプレビュービルド設定](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/)

## See Also

- [Node.js variant](../blog) -- same template using SQLite and local file storage
- [All templates](../)
- [EmDash documentation](https://docs.emdashcms.com/)
