# 学习中心 v0.3.1 测试版

基于 study-408 的 feat/multi-subject-ds 分支，基线为 430f99ca29e95672b063a7c0071f60422d46c794。

从此目录运行 python -m http.server 8080，在浏览器打开 http://localhost:8080/ 。也可在 Node.js 22.12+ 环境运行 node scripts/offline.mjs 生成单文件版。

首页按 subjects.json 中已开放的学科显示入口。目前仅数据结构有正式课程。章节页可打开关联知识点。首页和串章节都有 KMP 训练入口。自定义模式串后点击生成题目，再填写每个位置的 next。练习不计入选择题正确率。

学习进度仅保存在当前浏览器的当前站点。换域名、打开本地文件或换设备前先导出进度。v1 导入只替换数据结构进度并保留已有累计答题统计，v2 导入会替换所有学科。线上升级前保留原始备份。

## 检查

- node scripts/check.mjs
- node scripts/test-migration.mjs
- node scripts/test-center.mjs

第三项使用模拟 DOM 检查单文件版的六个页面、答题卡和 KMP，不包含浏览器视觉验收。
