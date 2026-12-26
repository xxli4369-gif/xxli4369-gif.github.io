# 芯创工坊 · 协作与发布指南

## 仓库与线上地址

- 仓库：<https://github.com/xxli4369-gif/xxli4369-gif.github.io>
- GitHub Pages 静态预览：<https://xxli4369-gif.github.io/>
- `main`：完整网站源码与构建好的浏览器端资源。日常开发、提交和拉取请求都针对这个分支。
- GitHub Pages：由 `.github/workflows/pages.yml` 在每次推送到 `main` 后运行 `work/build-github-pages.mjs` 并发布生成物，不需要把构建目录提交进仓库。

> 这个仓库名同时是 GitHub 的用户站点仓库，因此 Pages 地址位于域名根路径。网站内部使用 `/create`、`/portal.css` 等根路径；如改成普通项目仓库，需要同时把页面、脚本和样式中所有根路径改为带仓库前缀的地址，不能只改 Pages 设置。

## 队友首次开始开发

环境：Windows、PowerShell 7、Node.js 24 LTS、Git；可选的界面回归脚本另需本机 Edge。

~~~powershell
git clone https://github.com/xxli4369-gif/xxli4369-gif.github.io.git
cd xxli4369-gif.github.io
npm ci --prefix work/project-results
node work/build-stocked-workbench.mjs
& ./work/project-results/Start-Workbench.ps1
~~~

然后打开 <http://localhost:8765/>。默认只监听本机回环地址；需要让同一可信局域网内的设备打开时使用 `-Lan`，共享或遥控说明见 `README.md` 和 `work/deploy/上线说明.md`。

不想配置本地环境时，可直接打开 [GitHub Pages 预览](https://xxli4369-gif.github.io/) 查看首页、器件库、示例项目以及接线/仿真界面。

## 建议的协作流程

1. 从 `main` 新建自己的分支，例如 `git switch -c feature/xxx`。
2. 小步提交并推送到自己的分支，发起 Pull Request，说明改动了哪些页面或器件、如何验证以及是否影响构建。
3. 至少一名队友检查后再合并到 `main`；`main` 保持可运行、可构建。
4. 合并后查看 GitHub Actions 的 `Deploy GitHub Pages` 运行结果；成功后刷新线上预览。Pages 属于只读演示，不保存任何用户项目。

仓库当前是公开仓库，便于队友直接查看、克隆和提交 Pull Request。需要直接向本仓库推送的队友，可由仓库所有者在 GitHub 仓库的 **Settings → Collaborators** 中邀请对应 GitHub 账号。

## 密钥、数据与体积约定

- 不要提交真实的短信、DeepSeek、管理员或其他服务密钥。环境变量样例在 `work/deploy/env.example`，正式部署时在服务器上另行创建 `.env`。
- `*.env`、`.env`、`*.sqlite*`、日志、`admin-local-key.txt`、`node_modules/` 和 QA 临时预览均被 `.gitignore` 忽略。不要用 `git add -f` 把它们加进来。
- 本机预览数据库和管理员密钥位于运行机器的用户数据目录，不属于仓库内容；本机测试账号或项目也不应复制到公开仓库。
- 为便于队员克隆，仓库保留网站运行所需的优化后器件图（`work/front-renders` 中的 WebP/JPG）、`work/inline-renders`、构建后的 `work/project-results`、器件数据与源码；体积很大的 `work/image-sources/**/*.png` 原始生成图、`work/front-renders/*.png` 中间原稿、`work/assistant/preview/` 录屏与 `outputs/*.zip` 归档只留在本地工作目录，不纳入 Git。若确实需要把原始素材纳入版本管理，请先与所有者商定 Git LFS 或其他大文件存储方案，不要直接强制提交。
- `work/.asset-tools` 的图片处理与界面测试依赖独立安装：`npm ci --prefix work/.asset-tools`。已有测试脚本与依赖位于同一目录。

## 更新 GitHub Pages 静态版

~~~powershell
node work/build-github-pages.mjs
~~~

生成目录默认为 `work/.github-pages-build/`（被忽略），其中包含：

- 门户、项目广场、器件库和静态路由页面；
- 浏览器端工作台、Three.js、Rapier、器件照片及全部预生成的控制器件引脚 SVG；
- 仅返回访客状态的静态 `/api/account` 与已关闭的 `/api/assistant/status`；
- 学习中心、虚拟实验室、文件协作与本机学习记录，页脚标明公开预览状态。

改动 `work/project-results` 中的运行时文件后，如果新增了浏览器直接加载的脚本、样式或资源，也要同步更新 `work/build-github-pages.mjs` 的 `runtimeFiles` 清单。`work/project-results/server.mjs` 的完整服务端逻辑不变；静态版只做导出适配，不应成为唯一源码。GitHub Actions 会运行同一个生成命令；本地也可先查看生成的页面，或手动把生成目录发布到 Pages 进行排错。

## 维护课程与实验

- `work/project-results/academy.js` 定义课程、参数演算和实验路由。新增课程时使用唯一且稳定的 ID，并指向一个可烧录的工作台示例。ID 也是本机学习记录的一部分。
- `study-pages.js` 管理学习、实验、个人和团队页面。`bench-guide.js` 通过 `work/studio-workbench.js` 提供的接口读取实际接线与运行快照。`academy.css` 包含响应式样式。
- 编辑工作台模板、引擎或生成脚本后，先运行 `node work/build-stocked-workbench.mjs`，一并提交四个生成的工作台 HTML。Pages 构建直接复制这些文件。
- 构建静态站后，在项目根目录用 `py -m http.server 8789 --bind 127.0.0.1 --directory work/.github-pages-build` 预览。在另一终端运行 `node work/.asset-tools/check-academy.mjs`。可以用 `TEST_BASE` 和 `EDGE_PATH` 指定测试地址和浏览器可执行文件。

## 静态版与完整版的边界

| 功能 | 本地 / 自有服务器（`main` 源码） | GitHub Pages 静态预览 |
| --- | --- | --- |
| 首页、项目广场、器件库、示例工作台 | 可用 | 可用 |
| 接线、器件外观与浏览器端仿真 | 可用 | 可用（访客试用、导出 JSON） |
| 账号注册登录、云端项目同步、管理后台 | 需要 Node 服务 | 文件模式，通过 JSON 导入或导出项目 |
| 在线 DeepSeek / 短信 / 共享遥控 | 配置环境变量并运行服务后可用 | 不提供；小芯使用本地指引 |

公开静态站只应包含适合公开的演示内容，不要把真实用户数据接入 Pages 构建产物。需要永久在线且具备账号与共享能力的部署，请按 `work/deploy/上线说明.md` 在支持长驻 Node.js、HTTPS 与持久卷的服务器上运行，并使用独立的生产环境变量和数据目录。
