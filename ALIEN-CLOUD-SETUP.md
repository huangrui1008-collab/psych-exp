# Alien Zoo 跨设备保存部署记录

目标：原网站接入原 Supabase 项目 `moryybvgocdtevhmaqyd`；不更换网站、不重建数据库、不删除或改写旧报告数据。

## 部署顺序

1. 在原项目应用 **仅新增** 的迁移 `supabase/migrations/202612080001_alien_cloud.sql`。先核对既有 `study2_researchers`、`study2_reserve_quota` 与已确认的 `huangrui1008@gmail.com` 用户；这次不创建新账号或替换密码。新表名为 `alien_zoo_sessions`，不使用旧报告表。
2. 部署 `supabase/functions/alien-data/index.ts` 和它的依赖文件。函数名为 `alien-data`；平台 `verify_jwt=false`，由函数内的参与凭据或真实 Auth 用户、确认邮箱及名单校验负责鉴权。仅使用 Edge Function 已有的 SUPABASE_URL 与 SUPABASE_SERVICE_ROLE_KEY，任何服务端密钥都不得写进网页或仓库。不会改动原 AI 函数或 DeepSeek 密钥。
3. 在本机运行 `node scripts/enable-alien-cloud.mjs`。脚本必须确认后台版本、安全就绪、匿名研究接口被拒绝及匿名直接读表被拒绝，才会添加公开的 ALIEN_DATA_API_BASE 配置。
4. 在原项目发布网页改动。保持原随机链接及 `?group=A`、`?group=B`。没有完成第3步时不要把本分支当作已接通。
5. 线上用两个独立浏览器分别完成 A/B 流程；本人用原研究者账号登录研究者工作台，核对两条记录、逐题作答、十轮实际食谱、对话和导出。测试记录保留并标记来源，不删除真实记录。

CLI 部署方式（仅在已由本人登录 Supabase CLI 的情况下）：

```sh
supabase functions deploy alien-data --remote=moryybvgocdtevhmaqyd --no-verify-jwt --use-api --yes
```

## 自动保存与权限

- `/start` 只返回当前参与者分组及保存元数据，根入口由服务端随机分组；固定入口保留 A/B。随机组在恢复任务时不更换。
- 每位参与者有独立 UUID 和256位凭据。凭据只存在该浏览器的独立存储键及本人的保存请求中，不写入实验记录或导出；服务端只存 SHA-256。
- `/save` 不返回研究数据；没有被试云端读接口。逐轮实际食谱、量表范围、来源版本和编号被核对；旧保存不能回退、改写已提交回答或覆盖另一参与者。保存版本冲突会显示错误。
- 作答变化后自动保存，断网保留本机备份与待传队列；联网、刷新或重新打开后重试。离开页面时尽力发送小记录，但不承诺浏览器强退时尚未上传的数据已入库。保存状态以接口确认后的文字为准。清除浏览器数据会丢失未上传备份和本次参与凭据。
- `/research/records`、`/research/schema` 每次核验 Supabase Auth 当前真实用户、确认邮箱 `huangrui1008@gmail.com` 和研究者 UUID 名单。其他邮箱即使有名单记录也拒绝；下载再次校验权限。数据库表对 public/anon/authenticated 无表或列读写授权，RLS开启，无浏览器直读策略。只有服务端 service_role 访问。
- 工作台登录后每20秒刷新，显示服务器登记/保存时间、组别、阶段、退出及结束状态。分页读取全部记录；读取失败清空汇总，不能以部分人数冒充完整结果。导出尊重界面筛选，JSON保留全部记录，CSV展开各题原始回答并保留数组字段。
- 旧本机记录从同一浏览器、同一入口重新打开后可补传，标记 `existing_browser` 并保留旧 createdAt；服务器 created_at 是真实补传登记时间。无法从研究者电脑凭空找回从未上传、只在他人设备上的数据。
- 知情同意使用已确认的原文；只有显式同意且版本、正文哈希、原PDF哈希和时间字段有效时，服务端才保留 obtained=true，并添加首次 received_at。后续不得抹去或改写已同意的版本与时间；退出由退出状态记录。旧记录的 obtained=false 不回填。旧活动继续前需明确同意，同时保留 consent_history 与 after_legacy_activity 标记。自我评估接入原网页四档单选，保存 self_estimate 及 flow_steps.self_assessment；完整无占位流程标记 completed，历史占位仍标记 finished_with_placeholders。原有 is_test 标记不在本次调整。原量表不新增总分、反向计分或临时条目。

## 验证与回退

`npm test` 包含参与者凭据隔离、只允许已确认邮箱和名单、匿名直读拒绝、迁移重复执行/保留旧数据、A/B完整流程、断网恢复、各题/食谱关联、205条分页及授权撤销后阻止导出。

撤回网页中的 ALIEN_DATA_API_BASE 可以退回原本机保存方式；新增表及既有数据保留，不能通过删除表来回退。原 experiment-api 与 research-api 继续独立运行。

## 2026年12月8日线上后台验收

已通过 Supabase CLI 3.5.0 核对原 psych-exp 项目并应用新增表迁移；alien-data 已部署。原报告表仍保留1条原有记录，研究者账号已确认且在名单中。A、B、随机入口各新增1条 test_label=cloud-deployment-verification-20261208 的验收记录，真实入库的草稿值和组别已通过只读查询核对。匿名研究记录/字段接口、无效登录与匿名直读表均返回401；跨参与者保存及不允许来源返回403。验收记录默认在工作台隐藏，不计入参与统计；研究者可勾选显示后核对和导出。前端发布成功与否应以公开 config.js 和网页文件实际内容核对，不能只凭本机启用状态判断。

## 知情同意材料更新

consent-material.js 与 supabase/functions/_shared/consent-material.mjs 必须同步部署且测试逐字匹配；源PDF SHA-256为 e4e913d0b0c11d53bf14be108dba13cc9620d9d5f34c85f5d7fbcdba06e9dff6。应先部署兼容旧记录的后台校验，再发布前端；不同意不会进入后续问卷或游戏。已完成旧记录不修改；进行中旧记录在原编号与组别下记录一次新的明确决定，之前的占位与已答内容保留。材料未加载时停止进入任务。页面参与编号仅用于定位恢复记录，不是研究者密码或保存凭据。

后续v2修订仅删除研究目的并重排章节；v1同意原样保留、继续有效。先部署兼容两个版本的后台，再发布v2前端。PostgreSQL jsonb会重排对象键，历史投喂和作答保护采用语义JSON比较；实际值和数组顺序发生变化仍拒绝。
