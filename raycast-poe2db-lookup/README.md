# Raycast PoE2DB Lookup v0.2.0

## 安装或升级

安装 Raycast 和 Node.js 后，解压插件包，在包含 `package.json` 的目录执行：

```sh
npm install
npm run dev
```

Raycast 打开扩展后可停止开发命令。在 Raycast 中运行 `Search PoE2DB Names`，按需自行设置快捷键。升级时会先显示旧词库，后台更新完成后标题显示 `PoE2 1.0`。之后直接使用本地索引。

在编辑器里呼出查询，搜 `jdz`，确认决斗者下方有骑士、武器大师；搜 `Shadow`，确认暗影下方有刺客、潜行者。搜 `ck` 并选「粘贴为…」中的英文，回到编辑器应看到 `Assassin`。更新失败时可继续使用旧词库，联网后运行 `Refresh PoE2DB Data` 重试。

## 数据来源

查询使用 [PoE2DB](https://poe2db.tw/) 简中、繁中和英文自动补全数据。三语名称按 `value` 对齐，优先使用实时译名。若专页也未提供译名，保留原始 `value`。

`src/poe2db-1.0.json` 是从 PoE2DB 1.0 专页提取、筛选并按 `value` 整理的补充词表，来源包括 [职业与升华](https://poe2db.tw/tw/Ascendancy_class)、[宝石](https://poe2db.tw/tw/Conquerors_of_Wraeclast_gems)、[传奇物品](https://poe2db.tw/tw/Conquerors_of_Wraeclast_uniques)、[赛季物品](https://poe2db.tw/tw/Conquerors_of_Wraeclast_items)、[天赋](https://poe2db.tw/tw/Notable)、[地图天赋](https://poe2db.tw/tw/Atlas_passive_skill)、[第五章](https://poe2db.tw/tw/Act_5) 和 [第六章](https://poe2db.tw/tw/Act_6)。补充词表沿用 PoE2DB 标注的 [CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)；插件代码的 MIT 许可不适用于该词表。
