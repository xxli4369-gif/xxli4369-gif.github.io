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
4. 合并后查看 GitHub Actions 的 `Deploy GitHub Pages` 运行结果；成功后刷新线上预览。Pages 无项目数据库，支持浏览器直连及本机文件交接。

仓库当前是公开仓库，便于队友直接查看、克隆和提交 Pull Request。需要直接向本仓库推送的队友，可由仓库所有者在 GitHub 仓库的 **Settings → Collaborators** 中邀请对应 GitHub 账号。

## 密钥、数据与体积约定

- 不要提交真实的短信、DeepSeek、管理员或其他服务密钥。环境变量样例在 `work/deploy/env.example`，正式部署时在服务器上另行创建 `.env`。
- `*.env`、`.env`、`*.sqlite*`、日志、`admin-local-key.txt`、`node_modules/` 和 QA 临时预览均被 `.gitignore` 忽略。不要用 `git add -f` 把它们加进来。
- 本机预览数据库和管理员密钥位于运行机器的用户数据目录，不属于仓库内容；本机测试账号或项目也不应复制到公开仓库。
- 为便于队员克隆，仓库保留网站运行所需的优化后器件图（`work/front-renders` 中的 WebP/JPG）、`work/inline-renders`、构建后的 `work/project-results`、器件数据与源码；体积很大的 `work/image-sources/**/*.png` 原始生成图、`work/front-renders/*.png` 中间原稿、`work/assistant/preview/` 录屏与 `outputs/*.zip` 归档只留在本地工作目录，不纳入 Git。若确实需要把原始素材纳入版本管理，请先与所有者商定 Git LFS 或其他大文件存储方案，不要直接强制提交。
- `work/.asset-tools` 的图片处理与界面测试依赖独立安装：`npm ci --prefix work/.asset-tools`。已有测试脚本与依赖位于同一目录。

## 验证账号、验证码与后台用量

- `check-identity.mjs` 验证手机号/邮箱解析和显示名称约束；`check-accounts.mjs` 用注入的模拟 SMS/邮件发送器验证注册、验证码登录、重置、改名、会话与通道关闭行为；`check-account-migration.mjs` 验证旧 phone-only 数据库迁移保留密码、项目、会话和外键。
- `check-assistant-usage.mjs` 验证上游 Token 回报与失败记录；`check-usage-admin.mjs` 验证后台调用/Token 汇总、筛选与脱敏导出；`check-server-usage.mjs` 启动真实 HTTP 服务并用模拟 DeepSeek 响应验证“注册 → 小芯调用 → SQLite → 管理后台”闭环。
- 启动隔离的本地完整服务（测试端口 8772、独立 `WORKBENCH_DATA_DIR`）后运行 `check-auth-admin-ui.mjs`（设置 `TEST_BASE`、`AUTH_DATA_DIR`），真实浏览器注册邮箱账号、修改显示名并确认管理后台的 API/Token 页。
- `accounts.mjs` 和 `admin-api.mjs` 仅用于完整 Node 服务，不进入公开 Pages 构建；`identity.mjs` 必须包含在部署包清单。GitHub Pages 静态预览没有账号/管理后台。正式环境的外部验证码配置及成本见[账号系统与后台说明](outputs/账号系统与后台说明.md)。

## 验证 CAD 特征、材料与设计检查

- `cad-review.js` 是浏览器与 Node 测试共用的材料/质量/OBB 干涉计算模块；新增浏览器运行时文件时请同步三个白名单（Pages 构建、站点打包、MIME 表）。
- `node work/.asset-tools/check-cad-features.mjs` 验证圆角/六角实体、孔/槽/抽壳、材料质量与串行化、质心、干涉和 CSV。
- 启动完整服务后运行 `node work/.asset-tools/check-cad-ui.mjs`，真实浏览器会完成添加圆角盒、修改半径、切换材料、加工三种特征、查看设计检查并下载 CSV。
- 第二批升级由 `check-fluid.mjs` / `check-fluid-ui.mjs`（水箱体积模型）、`check-traction.mjs`（轮胎附着上限）与 `check-mates.mjs` / `check-mates-ui.mjs`（参数化配合）覆盖；新增运行时模块 `mates.js` 同样必须加入三个资源清单。配合求解器升级（距离/角度/同轴、同件叠加、冲突与过约束提示、配合列表）由 `check-mates.mjs` 与 `check-mate-solver-ui.mjs` 覆盖。
- 自建 CAD 实体的二进制 STL 导出由 `check-cad-export.mjs` 做边界、法线、加工后网格和导入往返验证；浏览器下载在 `check-cad-ui.mjs` 内验证。
- 可选 Rapier 车轮/悬挂多刚体底盘由 `check-rover-suspension.mjs` 做纯 Node/Rapier 物理验证（悬挂下沉、质量/惯量、滚动阻力、坡度、逐轮滑移、差速转向、撞墙、前后防倾滑撬支撑与支反力），`check-rover-suspension-ui.mjs` 用本机 Edge 验证驱动模型切换与撤销、自平衡/悬架读数、CSV、关闭辅助后倾倒、坡度面板和滑撬开关。默认的差速运动学兼容性仍由 `check-traction.mjs` 覆盖；该功能没有新增运行时文件。
- 自动化与人工改动前先读根目录 `ROADMAP.md` 的每轮约束；一次只交付一个可验证切片，不把估算、运动学或简化模型说成完整物理求解。

## 更新 GitHub Pages 静态版

~~~powershell
node work/build-github-pages.mjs
~~~

生成目录默认为 `work/.github-pages-build/`（被忽略），其中包含：

- 门户、项目广场、器件库和静态路由页面；
- 浏览器端工作台、Three.js、Rapier、器件照片及全部预生成的控制器件引脚 SVG；
- 仅返回访客状态的静态 `/api/account` 和独立部署的在线问答接口；
- 学习中心、虚拟实验室、文件协作与本机学习记录，页脚标明公开预览状态。

改动 `work/project-results` 中的运行时文件后，如果新增了浏览器直接加载的脚本、样式或资源，也要同步更新 `work/build-github-pages.mjs` 的 `runtimeFiles` 清单。`work/project-results/server.mjs` 的完整服务端逻辑不变；静态版只做导出适配，不应成为唯一源码。GitHub Actions 会运行同一个生成命令；本地也可先查看生成的页面，或手动把生成目录发布到 Pages 进行排错。

## 维护课程与实验

- 课程原始标识和实验顺序保持稳定。学习顺序由 `Academy.path` 和 `Academy.ordered` 管理，新增主线课时同步维护阶段列表。编程练习的参数由 `Academy.practice` 校验，使用本地模板生成代码。网址仅传课号与数值，禁止直接执行来自网址的源码。
- 运行 `node work/.asset-tools/check-academy-content.mjs` 检查课程数据，再对隔离服务设置 `TEST_BASE` 并运行 `check-mcu-path.mjs`、`check-academy.mjs`、`check-flight-lab-ui.mjs` 验证课程导航、实操、进度及移动布局。

- `work/project-results/academy.js` 定义课程、参数演算和实验路由。新增课程时使用唯一且稳定的 ID；动手课要指向一个可烧录的工作台示例，专业专题用 `experiment:false` 标记并可用 `related` 指向已有实验。ID 也是本机学习记录的一部分。
- `study-pages.js` 管理学习、实验、个人和团队页面。`bench-guide.js` 通过 `work/studio-workbench.js` 提供的接口读取实际接线与运行快照。`academy.css` 包含响应式样式。
- 编辑工作台模板、引擎或生成脚本后，先运行 `node work/build-stocked-workbench.mjs`，一并提交四个生成的工作台 HTML。Pages 构建直接复制这些文件。
- 构建静态站后，在项目根目录用 `py -m http.server 8789 --bind 127.0.0.1 --directory work/.github-pages-build` 预览。先运行纯 Node 的 `node work/.asset-tools/check-academy-content.mjs` 检查 34 门课程的结构、公式滑块与专题必填内容，再在另一终端运行 `node work/.asset-tools/check-academy.mjs` 做 Edge 交互与响应式回归。可以用 `TEST_BASE` 和 `EDGE_PATH` 指定测试地址与浏览器可执行文件。

## 验证多端协同和小芯

- 静态站和完整服务共用 `studio-assets.mjs` 的资源白名单。构建器缺少生产依赖时按锁文件执行 `npm ci`，无需在仓库保存第三方依赖目录。增加器件正面图后，运行 `node work/.asset-tools/studio-vision-index.mjs` 更新本机比对索引。
- 启动上面的预览后运行 `node work/.asset-tools/check-studio-kit.mjs`。覆盖两个独立浏览器上下文的 WebRTC 授权、遥控、草稿同步、交接，以及文字识别、手绘、批注往返、自动接线、诊断和报告。测试用本地信令交换和模拟视觉接口，不需要密钥。
- 上线前另用手机与平板检查相机、语音和触控笔权限。同网直连不会请求公共信令。快速配对使用 PeerJS 和 Google STUN，页面要保持前台。无 TURN 中继，网络隔离可能阻止连接。
- 可选的视觉模型只在完整服务中配置。设置 `VISION_API_URL` 为兼容 OpenAI Chat Completions 的 HTTPS 完整路径、`VISION_MODEL` 为支持图像输入的模型，并在服务器私下设置 `VISION_API_KEY`。只有用户主动确认，才会把处理后的照片提交给配置的服务。不可把密钥写入前端或仓库。

## 小芯在线问答的部署与维护

- [问答服务](https://xinchuang-xiaoxin-4369.xxli4369.chatgpt.site)单独发布。仓库中的 `work/team-assistant.mjs` 负责来源校验和请求限流。`node work/build-assistant-worker.mjs <输出文件路径>` 将工作台器件目录和问答逻辑打包成 Worker ES 模块，替换对应 Sites 源码的 worker/index.js，走独立发布流程。GitHub Actions 只发布前端。
- 云端机密变量为 `DEEPSEEK_API_KEY` 和 `DEEPSEEK_MODEL`。修改后需重新部署。密钥不得写入仓库、前端或日志。
- 所有访客都能直接从工作台提问，费用由服务所有者承担。Worker 按服务实例限流，每个来源 IP 每分钟最多 12 次，实例每分钟最多 36 次，同一实例最多同时处理 4 次请求。来源检查不能替代身份验证，这些限制也无法作为全局费用上限。请在模型服务商处监控余额与用量。网络异常时不自动重放付费请求。
- 运行 `node work/.asset-tools/check-team-assistant.mjs` 检查免登录提问、来源限制、凭据隔离和限流，测试使用模拟上游。

## 静态版与完整版的边界

| 功能 | 本地 / 自有服务器（`main` 源码） | GitHub Pages 静态预览 |
| --- | --- | --- |
| 首页、项目广场、器件库、示例工作台 | 可用 | 可用 |
| 接线、器件外观与浏览器端仿真 | 可用 | 可用（访客试用、导出 JSON） |
| 账号注册登录、云端项目同步、管理后台 | 需要 Node 服务 | 文件模式，通过 JSON 导入或导出项目 |
| 浏览器直连、实时读数、授权遥控与项目接续 | 支持 | 支持 |
| 本机图像比对、手绘、接线与教学辅助 | 支持 | 支持 |
| 小芯在线问答 | 配置 DeepSeek 后可用 | 无需登录，直接调用独立服务 |
| 短信、服务器中转遥控 | 配置环境变量并运行服务后可用 | 未启用 |

公开静态站只应包含适合公开的演示内容，不要把真实用户数据接入 Pages 构建产物。需要永久在线且具备账号与共享能力的部署，请按 `work/deploy/上线说明.md` 在支持长驻 Node.js、HTTPS 与持久卷的服务器上运行，并使用独立的生产环境变量和数据目录。

## 小芯自动接线与代码回归

启动工作台后，在另一终端把 `TEST_BASE` 设为服务实际地址。测试用浏览器标签页内的模拟应答检查在线流程，无需密钥。

~~~powershell
$env:TEST_BASE = "http://127.0.0.1:8765"
node work/.asset-tools/check-routing.mjs
node work/.asset-tools/check-program-edit.mjs
~~~

- `studio-pin-planner.js` 识别真实端子、器件角色和总线功能。普通 GPIO 模拟的总线须经选择，不能据此认定芯片具有对应的硬件复用功能。
- `studio-routing.js` 负责保留现有网络、检查候选和批量提交。接入新器件时，请同时测试缺电源、信号冲突、部分接线和重复扫描。
- `studio-firmware.js` 按当前主控的实际连通网络生成采集、显示和阈值联动代码。新增驱动时，在对应的仿真运行时注册器件行为，并在 `work/hardware-guide.js` 补上实机库。

### 如何解读覆盖数字

扫描遍历 `catalog.json`，每次给一个主控匹配 AHT20，或给一个外设匹配 ESP32。检查输出中每个端点存在且同一导线没有重复。这个固定搭配没有给驱动器配置专用负载，也没有提供额外的供电和限流元件。

- `contacts` 统计已定义端子的器件，`pending` 统计仍需核对端子的型号，`noPort` 统计没有电气端子的其他条目。
- `any` 包括只建议了电源或地线的条目。`signal` 用端点名称过滤供电线，包含待确认的软件总线，属于估算值。`other` 记录有端子但本次组合未得到建议的条目。
- 仿真测试另行验证传感器读数、屏幕显示、阈值控制、分压电路和错误 GPIO 修正。目录扫描不能用于宣称全部型号已验证编译、运行或实机安全。

### 发布前检查工作台与课程

在仓库根目录运行下面的命令。第二条命令使用本地构建产物和独立浏览器上下文，检查 18 种宽度、刷新恢复、关闭暂存、存储异常、助教入口和跨课程练习链接。设置 `PAGES_BASE` 后可对已部署站点执行同一组检查。

~~~powershell
node work/build-github-pages.mjs
node work/.asset-tools/check-pages-workbench.mjs
~~~

普通工作台的公开预览版只在当前标签页的 sessionStorage 保留最近三个编辑页的草稿，路由历史只记录随机标识。账号版沿用服务器保存，课程挑战沿用原有的进度记录。跨设备传递项目请导出 JSON。

### 参赛演示包验收

安装项目依赖后，用以下命令生成独立部署包。在 Windows 上设置 `RELEASE_BROWSER=1` 会用 Edge 从解压后的文件导入湿度控制项目，检查屏幕和舵机在阈值两侧的响应。其他系统可将 `EDGE_PATH` 设为 Chromium 可执行文件的绝对路径。验证脚本使用独立数据目录和离线 npm 缓存，首次执行前应安装过锁文件指定的生产依赖。

~~~powershell
node work/package-site.mjs outputs/参赛验收版-local
$env:RELEASE_BROWSER = "1"
node work/.asset-tools/check-release.mjs outputs/参赛验收版-local
~~~

`work/site-runtime-files.mjs` 由两套构建共用，只能包含可公开的运行资源。管理服务、私有配置、数据库和账号信息不得加入清单。示例和讲解见 [演示指南](work/deploy/演示指南.md)。

### 模拟输入接线回归

在经典 ESP32 30 针板上，将土壤湿度传感器 AOUT 接到 D18，另接 3V3 和 GND。检查接线和模拟运行都应说明 GPIO 18 不支持 ADC。小芯的「自动接线」允许在空闲 ADC1 引脚中选择 D35 并确认改接。接线和程序分两次确认，原程序若只使用一个静态模拟输入，可点「预览修改原程序」核对差异，再填入并运行。共享其他负载的信号网、分压器和 PCB 内部走线需人工核对。

`check-routing.mjs` 覆盖手动接错、已占用引脚、面包板、改接后撤销、模拟量与数字量区别、5 V 信号直连及限压分压、修改代码时保留注释和其他常量。对器件库的遍历只验证候选端点存在，不代表每个型号均通过实物验收。经典 ESP32 的 ADC 映射不适用于 C3、S3 或其他系列。仿真按已知供电和接线拓扑检查，无法代替实测电压、输入阻抗、噪声和校准。

### 课程接线与参考程序

课程实验默认留空导线，保留学生自己接线和编程的机会。进入「课程实验 · C 子集」后，小芯的自动接线按本课手册和当前导通关系逐项核对。可以只勾选部分导线，也可以确认全部补接并预览参考程序。预览不会改动编辑器，填入并烧录后仍需自己观察和调整参数。

在本地工作台服务上运行 `node work/.asset-tools/check-course-routing.mjs`，默认地址为 `http://127.0.0.1:8789`，可用 `TEST_BASE` 覆盖。本地覆盖 97 个带课程模型的实验，包括 STM32 的 PA0-WKUP 采样、51 的 P1.0 灌电流点灯、接反的电阻两端、按键同侧引脚、错误接线、部分补线、撤销重做、保护新草稿和手机宽度下的操作。GitHub Pages 模式只抽查 5 节课及异常处理。手动接线、达标参数和故意写错寄存器的检查见 `check-chip-lab.mjs`。

课程接线按手册规定的拓扑判断。额外负载或其他等效设计可能需要手动确认。课程内的电源、时钟和外设初始化由教学模型提供，参考程序仅供课程仿真，未验证完整实机固件。
