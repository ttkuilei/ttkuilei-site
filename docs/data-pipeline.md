# 统一表格说明

工作簿名建议为 `ttkuilei 站点数据`。每个工作表第一行是表头。`是/TRUE/1` 表示勾选，`否/FALSE/0` 表示关闭；`published` 留空时按未发布处理，`hidden` 留空时按正常显示处理。

## `合集`

`id,titleZh,titleEn,type,sort,expectedCount,segmentId,hidden`

- `id` 是网站内部稳定的合集编号。
- `type` 填 `collection` 或 `series`。
- `sort` 控制合集目录顺序。
- 只有 AA PB 合集填写 `segmentId`。

## `视频`

`collectionId,videoId,sort,titleZh,publishedAt,durationSeconds,hidden`

`videoId` 是 BV 号，日期写 `YYYY-MM-DD`。有 `collectionId` 的行表示该视频属于对应合集；`collectionId` 留空的行表示尚未加入任何合集的投稿，它们仍会出现在首页和“所有视频”中。每小时的投稿同步会把表格中不存在的投稿自动追加到这里，并将 `collectionId` 留空。

以后把未入合集视频加入合集时，直接在这一行补上 `collectionId` 和 `sort`（或另起一行），不要修改 `videoId`。标题、日期、时长可以留空，同步会从 B 站补齐并缓存。

`hidden` 填 `TRUE`（也可填 `是` 或 `1`）时，该 BV 会从网站的合集页面和“所有视频”中隐藏；填 `FALSE`（或留空）则显示。它只控制网站，不会删除或修改 B 站视频；改回 `FALSE` 后，下一次同步会恢复显示。

## `分段`

`id,label,labelEn,order`

它是排行榜的版本分段，也是 AA 图的数据点颜色。新版本规则成立时新增一行；不要为了合并颜色而合并实际不同的榜单分段。

## `PB`

`id,category,segmentId,completedOn,time,videoId,published`

- `category` 填 `AA`、`AA_NO_THUNDER` 或 `ANY`。
- AA 两类的 `segmentId` 必填；Any% 留空。
- `time` 写 `6:37:32`、`20:28.061` 等最终时间。
- 同一个 BV 可关联两条成绩，例如同一视频同时给出普通 AA 和无雷结果。
- 这里没有累计分段列。同步不会从标题猜时间；只有明确登记且 `published=TRUE` 的行才进图。

## `排行榜`

`id,segmentId,rulesetId,status,reason,runner,date,time,videoUrl,proofUrl,published`

`status` 对应原榜 Check：`verified` 为已过审，`yes` 为符合 SRC 规则但尚未过审，`no` 为不合规；`reason` 在 `no` 时保存不过审原因，例如 `Used SQ`。网站按“分段 + 规则版本”统一排名，状态不拆开名次。`videoUrl` 和 `proofUrl` 可留空；空值不显示链接。原社区表格继续保留为公开来源。

同步任务每小时会先读取社区原榜的 `Verifiable` 和 `+Unverifiable` 两页并合并，再导入这张 `排行榜`：保留已匹配行的 `id`、`videoUrl`、`proofUrl` 和 `published`，新增行使用稳定的 `community-...` 编号；原榜中已删除的自动导入行会从统一表格移除，人工新增的非自动行保留。随后网站再从 `排行榜` 读取最新结果。

生成网站数据时，每个分段、规则版本和选手在每个视图中只保留最快 PB：勾选包含不合规成绩时，从全部成绩中取最快 PB；取消勾选时，只从 `verified` 和 `yes` 成绩中取最快 PB，再重新计算名次。

## `翻译`

`type,id,locale,title,description`

`locale` 填 `en`。目前只需覆盖视频标题；`id` 用 BV 号。标题留空时使用机器译文，机器也不可用时显示中文原文。

## 同步与失败

同步器逐 BV 获取公开视频信息，有限速等待。单个视频失败时保留该视频旧快照；整张表暂不可用时保留上一份有效数据文件。每次成功同步记录统一更新时间，页面超过六小时会标明滞后。
