# 盘中快照的 Cloudflare 部署

GitHub Pages 仍使用原来的网址和日频数据。Windows 登录任务 IndexBasisRealtime 每分钟读取米筐，新快照通过 HTTPS PUT 上传。Worker 从 D1 读取最新一批快照，GET /api/realtime 的返回格式和现有网页兼容。

## 一次性配置

1. 登录 Cloudflare，并启用 Workers 的 workers.dev 子域名。准备 Wrangler CLI，在本目录执行以下命令：

   ```powershell
   wrangler login
   wrangler d1 create indexbasis-realtime
   Copy-Item wrangler.example.toml wrangler.toml
   ```

2. 把上一步返回的 D1 ID 填入 wrangler.toml 的 database_id。用以下命令建表并部署读接口。

   ```powershell
   wrangler d1 execute indexbasis-realtime --remote --file schema.sql
   wrangler deploy
   wrangler secret put UPLOAD_TOKEN
   ```

   UPLOAD_TOKEN 使用至少 32 个可打印 ASCII 字符的独立随机值。空库 GET 会返回 waiting。未配置密钥时，PUT 一律被拒绝。

3. 在采集机上，用任务的 Windows 用户运行 D 盘采集项目中的 realtime_cloud_upload.py：

   ```powershell
   python realtime_cloud_upload.py --url 'https://indexbasis-realtime.YOUR_SUBDOMAIN.workers.dev/api/realtime'
   ```

   按提示输入同一个 UPLOAD_TOKEN。密码由 Windows DPAPI 加密，保存在当前用户 LOCALAPPDATA 下。正在运行的旧版本服务需重启一次加载新代码。此后更新本机配置会自动生效。

4. 确认公网 GET 返回 16 个合约的米筐快照，交易时段时间戳每分钟推进。将稳定的 /api/realtime URL 写入仓库根目录 realtime-url.txt（如果已设置仓库变量 REALTIME_BASIS_URL，则同步更新它），提交到 main。等 GitHub Pages 完成部署后，在原网页验证盘中表和日频快照。

5. 公网页面切换成功后，停止 IndexBasisRealtime 任务，用 D 盘采集项目的 install_realtime_task.ps1 -CloudOnly 重新注册并启动。此模式只保留 18091 本机预览端口。确认 Cloudflare Quick Tunnel 专用于旧盘中入口，再关闭对应进程。

## 运行方式

D1 只保留一条记录，重试不会累积历史。采集机断网时，云端继续返回上次快照，交易时段超过两分钟标为滞后。关机后重新开机并登录同一个 Windows 用户即可续跑，无需重新部署。公开访问仅提供快照字段，上传需要密钥，网页中不包含上传密钥。

## 不使用系统代理的 Pages 入口

如果采集机无法直连 workers.dev，但可以直连 pages.dev，可部署 functions/api/realtime.js。它复用 worker.mjs 的读写逻辑和原有 D1 绑定。复制 wrangler.pages.example.toml 为 wrangler.pages.toml 并填写现有 D1 ID，然后创建 Pages 项目并部署 pages-public。给 Pages 项目配置 UPLOAD_TOKEN。验证带密钥写入和公开读取后，把本机上传配置改到新的 /api/realtime URL，使用 realtime_cloud_upload.py 的 --direct；再更新 GitHub Pages 的 realtime-url.txt。保留旧接口至新链路验证成功。

Windows 登录任务仍在登录后启动，-CloudOnly 模式不使用临时隧道。
