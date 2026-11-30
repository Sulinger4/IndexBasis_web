# IndexBasis_web

## 盘中基差实时监控表（2026-11-30）

- 实时监控位于「日期区间」上方，按 IH、IF、IC、IM 分组，每组显示四个实际合约。指标为现货价格、期货价格、当前基差、非年化升贴水率、年化升贴水率、期内分红、矫正基差和年化升贴水率（剔除期内分红）。
- 盘中服务使用米筐实时基差接口和当日预测分红。现货与期货取同一份接口快照。两项年化均为 365 天线性公式，剩余天数按自然日差、最少按一天。分红未到时，价格指标仍显示，分红相关指标留空。
- D 盘上运行的 Windows 任务 IndexBasisRealtime 在当前用户登录时启动采集服务，现已运行。交易时段每分钟采集，午休和收盘后保留最后一批数据。快照保存在采集项目 data/realtime_snapshot.json，日志在 logs/realtime_basis.log。服务只监听 127.0.0.1:18091，仅提供 /api/realtime。日频采集和 GitHub Pages 发布独立运行。
- 前端改动在 D 盘 IndexBasisWeb-realtime 工作树的 realtime-monitor 分支。预览网站端口为 8000。公网部署需在新站仓库设置变量 REALTIME_BASIS_URL 为固定 HTTPS 入口（完整 /api/realtime 地址），再运行 Pages 工作流。公开入口应仅转发实时只读接口，并确认米筐数据展示权限。详见下方公网接入配置。

公网部署沿用现有 Cloudflare Quick Tunnel。实时服务在本机 18091 提供预览，并在回环端口 18090 为旧隧道提供相同的只读快照。公开 URL 配在 realtime-url.txt，仓库变量 REALTIME_BASIS_URL 可覆盖。Quick Tunnel 进程重启时地址会变，届时需更新地址并重新部署，长期运行可换成固定 HTTPS 入口。

Cloudflare Workers + D1 的本地实现与部署说明见 [realtime-cloud](realtime-cloud/README.md)。当前线上仍使用临时隧道，完成云端配置并验证后再切换。
