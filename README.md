# IndexBasis_web

## 盘中基差实时监控表（2026-11-30）

- 实时监控位于「日期区间」上方，按 IH、IF、IC、IM 分组，每组显示四个实际合约。指标为现货价格、期货价格、当前基差、非年化升贴水率、年化升贴水率、期内分红、矫正基差和年化升贴水率（剔除期内分红）。
- 盘中服务使用米筐实时基差接口和当日预测分红。现货与期货取同一份接口快照。两项年化均为 365 天对数公式，剩余天数按自然日差、最少按一天。分红未到时，价格指标仍显示，分红相关指标留空。
- D 盘上运行的 Windows 任务 IndexBasisRealtime 在当前用户登录时启动采集服务，现已运行。交易时段每分钟采集，午休和收盘后保留最后一批数据。快照保存在采集项目 data/realtime_snapshot.json，日志在 logs/realtime_basis.log。服务只监听 127.0.0.1:18091，仅提供 /api/realtime。日频采集和 GitHub Pages 发布独立运行。
- 前端改动在 D 盘 IndexBasisWeb-realtime 工作树的 realtime-monitor 分支。预览网站端口为 8000。公网部署需在新站仓库设置变量 REALTIME_BASIS_URL 为固定 HTTPS 入口（完整 /api/realtime 地址），再运行 Pages 工作流。公开入口应仅转发实时只读接口，并确认米筐数据展示权限。详见下方公网接入配置。

公网盘中监控使用 Cloudflare Pages Functions 和 D1。Windows 采集任务每分钟通过 HTTPS 主动上传，D1 保留最新快照，GitHub Pages 通过 realtime-url.txt 中的固定地址每分钟读取。交易时段采集机需开机、联网且同一 Windows 用户保持登录。关机期间仍可查看云端最后一份数据；盘中超过两分钟会提示数据滞后。重新开机并登录 Windows 后自动恢复采集。日频数据继续使用现有的 MySQL 和 GitHub 发布链路。

Cloudflare 部署说明见 [realtime-cloud](realtime-cloud/README.md)。本机采集任务使用直连模式访问 pages.dev，无需系统代理。
## 对数年化

盘中和日频的普通年化使用 ln(1＋基差÷现货价) × 365 ÷ 剩余自然日，剔除分红时把基差换成基差＋期内分红。两个结果以百分比显示，剩余天数最低按一天计算。

## 盘中收盘显示时间

交易日 15:01 再查询一次米筐。若快照无变化，且原始行情时间在 14:59:00 至 15:00:00 之前，网页按 15:00:00 显示。API 分开保留 quoteTime 和 displayQuoteTime；实际行情和计算指标仍取原快照。查询失败或有更新时沿用实际行情时间。
