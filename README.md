# ttkuilei 速通仪表台

零第三方依赖的中英双语静态个人站。AA 图里的“分段”指社区 AA RSG 榜单的版本分段，不是游戏内路线节点。

首页角色使用本地保存的 SkinViewer 与 SkinView3D（MIT）渲染原始 64×64 皮肤，包含帽子、外套等第二层纹理。速通切片页先展示后台缓存，再通过 B 站公开 JSONP 更新当前可见视频的播放、点赞和弹幕；接口不可用时不会隐藏缓存数值。

首页“最近上传”和“所有视频”页面共用 `data/all-videos.json` 的同一份排序与统计快照。`node scripts/import-uploads.mjs` 会通过 B 站投稿分页重新生成该文件；B 站风控可能要求在本机设置 `BILIBILI_COOKIE`。GitHub Actions 每小时尝试更新一次，失败时保留上一份快照。

“其他项目”中的 BlockSpeedrun 标签由 `data/blockspeedrun.json` 驱动；`node scripts/sync-youtube-playlist.mjs` 每小时从公开 YouTube 播放列表读取视频，不依赖 YouTube API Key，失败时保留上一份快照。

速通切片页分为 Bilibili 与 Twitch 两栏。Twitch 栏由 `node scripts/sync-twitch.mjs` 通过官方 Helix API 更新；在仓库 Secrets 设置 `TWITCH_CLIENT_ID` 与 `TWITCH_CLIENT_SECRET` 后生效。未配置或接口失败时保留上一份切片，并始终提供 Twitch 切片主页入口。

## 本地运行

```powershell
node scripts/build.mjs
node scripts/serve.mjs
```

打开 <http://localhost:4173/zh/>。`dist/` 是完整静态产物，可部署到普通 CDN。构建不依赖 npm 安装。

```powershell
node --test tests/*.test.mjs
node scripts/check.mjs
```

## 自动发布

生产站部署在 Cloudflare Pages 项目 `ttkuilei`，公开地址为 <https://ttkuilei.pages.dev/>。

- `.github/workflows/deploy.yml` 在推送到 `main` 或手动触发时运行测试、校验、构建并发布。
- `.github/workflows/update-content.yml` 每小时同步公开内容，并在构建后直接发布。
- GitHub 仓库 Secrets 需要配置 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`。
- 如需同步统一表格，再配置 `GOOGLE_SERVICE_ACCOUNT_JSON` 与 `SITE_DATA_SHEET_ID`；其余可选 Secrets 见下方“自动同步”。

## 当前数据

仓库已完整导入 14 个合集／系列，共 **188 条成员关系、184 个唯一视频**；合集分页与系列成员均已核对。不要把密码或 Cookie 写进仓库或发到对话中。

184 个唯一 BV 的真实封面、发布日期、时长和统计已经通过公开视频接口补齐。PB 与榜单快照来自公开视频和原榜单；社区榜的 `Verified / Yes / No (原因)` 分别映射为已过审、合规和不合规。

## 完整导入

1. 需要更新全部成员时，在本地浏览器打开 UID `3546652853930972` 的合集列表，用 `data/collections.json` 中的 `seasonId` 分页读取公开合集；`node scripts/import-collections.mjs` 与 `node scripts/hydrate-videos.mjs` 可重复执行。
2. 运行 `node scripts/export-sheets.mjs`。`google-sheet/` 会出现六份 CSV。
3. 新建一个 Google 表格 `ttkuilei 站点数据`，依次导入为工作表：`合集`、`视频`、`分段`、`PB`、`排行榜`、`翻译`。
4. 把表格编号保存为 GitHub Variable `SITE_DATA_SHEET_ID`，并让只读服务账号可以查看这个表格。

`视频` 页同时保存合集成员和未入合集投稿：`collectionId` 为空的行仍会显示在“所有视频”，每小时同步会自动追加缺失的 B 站投稿。以后只需把未入合集行的 `collectionId`、`sort` 补上，即可加入合集；在 `PB` 或 `排行榜` 追加对应行即可新增成绩。定时任务会按 BV 号补齐标题、封面、发布日期、时长和统计。人工更改的标题、日期和时长优先于自动值。

`视频` 页最右侧的 `hidden` 用于软隐藏：填 `TRUE` 后，该 BV 会在下次同步后从网站合集和“所有视频”中隐藏；改回 `FALSE` 或留空后恢复。它不会影响 B 站原视频。

字段和示例见 [统一表格说明](docs/data-pipeline.md)。

## 自动同步

配置 `GOOGLE_SERVICE_ACCOUNT_JSON` 与 `SITE_DATA_SHEET_ID` 后，`node scripts/sync-community-leaderboard.mjs` 会把社区公开原榜导入统一表格的 `排行榜`，`node scripts/sync.mjs` 再读取统一表格并写回最后一份有效快照；`node scripts/sync-sheet-uploads.mjs` 会把未入合集投稿追加到 `视频` 页，因此服务账号需要该表格的编辑者权限。`OPENAI_API_KEY` 或 `TRANSLATION_API_KEY` 可选，用于翻译新增标题；`翻译` 工作表的人工英文标题始终优先，失败时保留中文。

`.github/workflows/update-content.yml` 每小时运行同步、测试和构建。网站没有访客统计、登录、评论、站内投稿或真实 YouTube 入口。

`cloudflare/content-cron/` 提供 Cloudflare Worker 备用定时器：每小时第 47 分钟检查 GitHub 同步任务，只有最近 50 分钟内没有任务时才补发 `workflow_dispatch`，用于应对 GitHub 原生 cron 偶发漏跑。
