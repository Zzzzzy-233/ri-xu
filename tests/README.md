# 日序 · 测试

## 构建与静态检查

在 `01-日序` 目录运行：

```powershell
python tests/check.py
```

它会从 `src/` 重新构建内存中的单文件 HTML，并检查：

- 模板占位符是否全部替换；
- 是否只产出一个内联 `<style>` 和一个内联 `<script>`；
- 手机版是否使用统一的 `#rixuStateSeed`；
- `SCHEMA_VERSION` 是否为 5，同步/数据层是否走统一 merge；
- 是否还有直接调用旧 `localStorage` API 的残留（`RIXU_STORAGE` 封装内除外）；
- 内联 JavaScript 能否通过 Node 语法检查。
- `src/js/00-core.js` 的纯逻辑单元测试（焦点评分、任务排序、周复盘统计与完成记录、复盘自动小结、时间区间合并、空档查找、单任务排程建议、周焦点多任务排程避让）。

也可以单独运行纯逻辑测试：

```powershell
node tests/core.test.js
```

## 浏览器端回归（数据层重构后已验证）

用无头 Edge 打开 `日序.html`，并在加载前写入 legacy localStorage 数据后检查：

1. schema 从旧版本迁移到 5；
2. 任务、备忘、习惯、打卡、复盘、课表、学期设置、课程资料、删除墓碑都能加载；
3. JSON 导出包含 `app: "rixu"`、`version: 5`、`schemaVersion: 5` 与全部数据；
4. 手机网页版只包含一个 `#rixuStateSeed`，没有旧的多个 `#rixuSeed` 等种子；
5. 修改 JSON 后导入，任务内容能更新；
6. mock GitHub Gist API 同步后，远端任务和课表能合并进本地，同时保留本地数据。

这些检查在本次重构中由无头 Edge 通过；以后改动数据层时建议按同样流程回归。
