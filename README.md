# 芯创工坊

> **GitHub 仓库：** <https://github.com/xxli4369-gif/xxli4369-gif.github.io>  
> **在线静态预览：** <https://xxli4369-gif.github.io/>  
> `main` 保存完整 Node.js 站点源码；推送到 `main` 后由 GitHub Actions 自动构建并发布静态预览。浏览器可以直接配对。小芯在线问答通过独立的 HTTPS 服务调用 DeepSeek。账号登录、项目云存储和服务端中转遥控需要运行完整服务。协作方式、环境变量和发布说明见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 从预测到独立验证

参见[实验教学验收记录和评分对照](docs/learning-evaluation.md)。192 节课均可从「本课实验路径」进入工作台。97 节采用单片机外设模型，95 节采用虚拟仪表与 C 数值计算。打开[换条件预测练习](https://xxli4369-gif.github.io/learn/?lesson=stm32-gpio#trial)，提交首次选择后可请小芯讲解。按本轮参数进入工作台，运行后通过「实验助教」采集读数，返回本课对照预测、预期及仿真结果。

在[PCB 限流电阻课](https://xxli4369-gif.github.io/learn/?lesson=pcb-led#trial)可体验编程验证。连接量值源和串口读数表，使用 `LAB_IN` 读取题设数值，写入 `LAB_OUT` 并烧录。程序需在多组输入下通过验证。这里检验公式和数值程序，实际制板请另行核对设计文件、元件规格与实测条件。

1. 在 [AI 学习中心](https://xxli4369-gif.github.io/learn/) 打开 [STM32 点灯](https://xxli4369-gif.github.io/learn/?lesson=stm32-gpio)。改变输出位，在「记录预测，开始实验」写下预期电流，再进入工作台接线、编程和运行。
2. 打开「实验助教」，在智能问答、教学、创作或诊断模式之间切换。教学提示依次说明现象、位置、原理、修改方案和确认修复。只有确定性较高的单一引脚错误才提供代码修复，供电风险需手动排除。自由项目可选择读数、比较条件和目标值，采样后查看实验报告。
3. 从「独立变式」进入 51 单片机实验，重新判断 LED 的导通方向。独立复测统计要求本轮自行编辑程序、未请求提示且采样时通过课程判定。自定目标与课程达标分别记录。小芯的跨项目实验记忆默认关闭，开启后可在学习能力分析中关闭并清空。
4. [我的知识库](https://xxli4369-gif.github.io/knowledge/) 可导入手册、课件、图片、代码和工作台项目。文件上限 32 MB。旧版 PPT 按文本段展示，扫描 PDF 可逐页识别，二进制工程可保存原件并补录说明。请对照原件核对引脚、单位和数值。检索在浏览器内完成，在线答疑仅在主动发送时提交问题、已勾选片段及其出处和显示的实验上下文。

资料原件、校订、课程笔记与统计按当前浏览器和身份保存。项目文件包含该项目的预测、复盘、采样与帮助记录，分享前请核对。网页仿真和规则诊断仅覆盖已建模部分，上电前仍须检查数据手册与实物接线。

本机服务启动后，运行 `node work/.asset-tools/check-lab-tutor.mjs` 检查预测接续、分级提示、修复确认、独立复测、实验报告和引用范围。测试使用合成资料和模拟的模型响应。运行 `node work/.asset-tools/check-course-routing.mjs` 检查课程电路。

## 用手机、平板和电脑做同一个实验

1. 电脑打开[旋钮控制舵机](https://xxli4369-gif.github.io/create/?in=pot10k&out=servo)，运行后打开「多端协同」。选择「生成邀请」，手机扫码，确认加入。两端核对四位数字，在电脑上允许查看读数，再授权遥控。拖动手机上的旋钮，观察舵机角度和串口值。
2. 需要把项目带走时，电脑单独启用「共享项目」。另一端可预览接线、程序和批注，保存副本或选「在本机继续实验」。先导出接收端未保存的项目。接续会断开并加载副本，需重新运行。同步为主设备向接收端单向更新，不能合并两边的独立修改。项目内的实验记录随副本转移，运行中的内存、聊天、账号、知识库和学习统计留在原设备。
3. 平板打开「手绘批注」，用手指或触控笔划过两个引脚，校正端点后确认接线。切换到「写批注」可在画布做标记，随项目导出。手机端打开小芯可语音输入，核对文字后再发送。语音支持取决于浏览器及麦克风权限。
4. 快速配对需要 PeerJS 公共信令和 Google STUN。若网络受限，可在可信 Wi-Fi 下使用「同网离线配对」，两端互扫或粘贴配对信息。配对期间保持页面打开，访客网络隔离、后台休眠或防火墙可能中断直连，无法直连时改用项目文件。请勿分享含密钥的程序。每次邀请只用一次，最多同时连接四台接收设备，同步项目上限为 3 MB。

## 嵌入式芯片学习与答疑

[AI 学习中心](https://xxli4369-gif.github.io/learn/)提供 15 条芯片路线。首页对照实验默认选择 STM32F103C8T6 和 AT89S52。点击「写 0」或「写 1」，比较两种接法的灯光与估算电流。展开「对照接线与代码」查看实际使用的输出引脚和配置片段。模型使用课程设定的电压、限流电阻和 2 V 红灯压降，实物需再核对器件和板卡手册。

在课程目录和单课页都可拖动星轨图标，点击「问小芯」连续提问。试试[51 定时器](https://xxli4369-gif.github.io/learn/?lesson=chip-8051)，把定时时间调至 20 ms，点「请小芯解释当前读数」，再带入工作台验证。答题后可根据选项继续追问。

开启在线答疑时，DeepSeek 会收到问题、近期在线对话和当前课的模型、参数、教材及相关选项。个人笔记与工作台编辑区不会自动附上。关闭在线选项后只查本机课程。对话保存在当前标签页的会话存储，按账号区分，最多 20 条，可清空。在线回答请结合数据手册与实验复核。

## 小芯实验指导

- 「拍照识别」在浏览器内读取英文丝印与数字，参考 561 张正面图推荐候选，允许手动改字、核对实物引脚并确认添加。纸图请标注器件名和每条线两端，例如 `ESP32 OLED`、`D21 SDA`、`D22 SCL` 分行书写。选择「模板校正」会注明推断部分。也可选择「逐线还原」，每行写全两端，例如 `ESP32 D18 - OLED SDA`。同型号使用 `OLED#1`、`OLED#2` 区分。检查跳过的标注并校正或取消任何候选导线。无标记电路、交叉线和近似型号仍需人工检查。
- 「小芯指导」可以输入目标或按画布配线。核对选型和每条导线，再确认补件与接线，预览程序后自行插入。改脚后要核对程序中的引脚定义。公开版按平台已有的方案和器件规则推断。
- 在同一面板检查供电、接线、代码和运行反馈，学习相关原理并按步骤操作。报告草稿使用本次页面中的操作和读数，补充结论后导出。学习分析结合本机自测和诊断记录推荐复习内容。未建模的器件和实机电气安全仍需对照手册验证。

## 课程与虚拟实验

- [免装库实验 · 激光测距、OLED 曲线与步进电机](https://xxli4369-gif.github.io/create/?example=ranging)可直接烧录并运行。在右侧改变目标距离，低于 200 mm 时示例停止发送步进脉冲。测距使用手动输入，未模拟光学噪声、真实测量周期或安全保护。
- ESP32 Arduino 网页仿真不下载或执行第三方库。标准 `#include` 可保留，网页按实际调用选择内置行为模型。小芯和「实机准备」单列需要安装的库、环境自带库和待核对项。未实现的 API 仍会提示具体原因，可请小芯适配网页，完整固件需在目标环境验证。
- [AI 学习中心](https://xxli4369-gif.github.io/learn/)共 192 节课，含 ESP32 主线 33 节、其余 14 条芯片路线 97 节、拓展课 20 节及电路与 PCB 课 42 节。可先选 [STM32F103（10 节）](https://xxli4369-gif.github.io/learn/?track=stm32) 或 [51 单片机 AT89S52（9 节）](https://xxli4369-gif.github.io/learn/?track=8051)。每条路线按代表型号教学，保留原课号和学习笔记。
- 系列课程的「工作台实验」可带入参数，查看波形、改变输入、验证目标读数，保存并导出最近 8 次结果。实验使用独立的理想外设模型，示例配置仅作讲解，未编译整板固件，不会自动在自由接线画布添加器件。达标练习与课程自测分别记录。
- 从[按键到亮灯](https://xxli4369-gif.github.io/learn/?lesson=mcu-first)开始。在[第一段程序](https://xxli4369-gif.github.io/learn/?lesson=mcu-blink)将亮灭时间调到 250 ms，点击「带入工作台」，再选择「烧录并运行」。五个 ESP32 编程练习支持带参运行，复用原有实验电路。中断、DMA、操作系统和跨平台课程使用原理演算与对照实验，具体芯片功能还需使用目标工具链和实机验证。
- [六桨为什么会偏航](https://xxli4369-gif.github.io/learn/?lesson=rotor-moment)可把课程滑块的正负倾角带入[三维试飞](https://xxli4369-gif.github.io/create/?example=quad&stage=world&rotors=6&axis=swirl&prop=apc97)。在竖直、径向外倾和两种切向倾斜间对照，记录转速、竖直推力、偏航力矩和角速度。APC Sport 9×7 可选曲线取自 [UIUC 螺旋桨数据库](https://m-selig.ae.illinois.edu/props/propDB.html)，只用于静推近似。
- [虚拟实验室](https://xxli4369-gif.github.io/lab/)提供跟做实验和缺线挑战。进入[第一课的挑战](https://xxli4369-gif.github.io/create/?in=clock&out=redled&lab=led&challenge=1)，补回缺线，运行程序，打开「实验手册」采样并写下观察。实验记录表明参考接线和当前程序通过运行检查，实验结论由学习者判断。
- [个人中心](https://xxli4369-gif.github.io/profile/)按当前浏览器和登录身份显示学习足迹，清理浏览器前可导出笔记。学习中心的小芯默认开启「在线答疑」。提交问题时会发送问题、同一课程及题目范围内的近期对话和课程数据，个人笔记不会自动发送。取消勾选可只使用本机课程参考。
- [团队协作](https://xxli4369-gif.github.io/team/)支持 JSON 文件交接、版本差异统计和分工评审。在工作台的「项目」菜单中导出文件，选择文件并添加任务，导出交接副本。队友导入后可以勾选任务，修改电路并再次导出。交接由成员自行传递文件，未提供多人实时编辑。

[器件缺口与无线体验](outputs/器件缺口与无线仿真.md) · [项目和运行说明](work/project-results/README.md) · [器件清单](outputs/器件覆盖与缺口.csv)

本机已装好依赖并构建时，在 PowerShell 7 的项目根目录运行下方命令，然后打开 [工作台](http://localhost:8765/)。

~~~powershell
& ./work/project-results/Start-Workbench.ps1 -ShareLan
~~~

站点默认监听 8765 端口。`-ShareLan` 仅在生成分享链接后提供局域网查看与授权遥控，限可信网络。只在本机使用时去掉 `-ShareLan`。需要在其他设备打开完整的工作台时可改用 `-Lan`。

[在线三维装配](https://xxli4369-gif.github.io/create/?stage=world) · [广场两轮小车](https://xxli4369-gif.github.io/car/?stage=world) · [智能工作间](https://xxli4369-gif.github.io/create/?example=room&stage=world)

三维场景按工作台器件编号同步，支持装配树、草图挤出、布尔运算、阵列、安装点、物理关节与 GLB / STL / OBJ 静态网格导入。CAD 2.0 进一步加入圆角盒、六角柱、钻孔、矩形槽、抽壳、材料预设和质量/质心/静态干涉检查（可导出 CSV）：在「CAD 建模与导入」添加尺寸驱动实体，在右侧修改长宽高、材料或圆角半径，选中固定实体后继续加工。材料预设同时作用于 Rapier 刚体的质量、摩擦和恢复系数；设计检查会明确区分自建零件估算与未计入的工作台电子模块，并给出总成包围尺寸、质心投影与支撑多边形（静态倾覆提示）和材料分组，可随设计检查一起导出 CSV。「装配与几何操作」的参数化配合在面贴合、中心对齐之外新增距离、角度与同轴，同一零件可叠加至多 8 条；配合列表显示剩余局部自由度估算，冲突条目给出警告并忽略，重复约束报过约束，仍属于规则化局部定位而非完整六自由度数值求解。

本轮新增测试：`node work/.asset-tools/check-cad-features.mjs` 检查新几何、材料、质量与干涉算法，`node work/.asset-tools/check-cad-ui.mjs` 检查浏览器里的建模、加工、审查和 CSV 下载。参数化配合的逻辑与界面回归由 `check-mates.mjs`、`check-mates-ui.mjs` 和 `check-mate-solver-ui.mjs` 覆盖（叠加距离 + 角度 + 同轴、参照件改尺寸、冲突/过约束提示、配合列表移除与撤销）。原有 `check-assembly.mjs`、`check-physics.mjs`、`check-world-ui.mjs`、`check-rigid-editor.mjs` 继续用于回归。

第二批升级：`check-fluid.mjs` / `check-fluid-ui.mjs` 验证水箱容量-流量-扬程-泄漏体积模型（旧 `%/s` 项目保持兼容）；`check-traction.mjs` 验证轮胎附着上限、冰面空转、低附着制动与转向，`check-ground-ui.mjs` 验证地面材质预设；`check-mates.mjs` / `check-mates-ui.mjs` 验证参数化面贴合、中心对齐及参照尺寸变化后的自动重算；`check-cad-export.mjs` 验证毫米单位二进制 STL 导出并能被现有导入器读回。运行手册见[演示空间使用说明](outputs/演示空间使用说明.md)，完整升级记录见[大赛升级说明](outputs/第二十届软件创新大赛-升级说明.md)。

可选 Rapier 车轮/悬挂：双轮底盘的「驱动模型」默认仍是差速运动学（旧工程兼容）；属性中可切换为「Rapier 车轮/悬挂（试验）」，切换后底盘是自由刚体、两只轮胎各自独立转动并有竖向弹簧阻尼悬挂，靠接触摩擦驱动。两轮同轴，需勾选「自平衡辅助」（PD 俯仰 + 阻尼）才稳定直线行驶；不开会前后倾倒。还可选「加装防倾滑撬（前后各一 · 刚性低摩擦支撑）」并调外伸：滑撬与两轮组成四接触点，不开自平衡也能静止、直行、倒车和差速转向，读数新增前后滑撬支反力。可调底盘/单轮质量、悬挂刚度/阻尼/行程、轮端扭矩上限、滚动阻力与初始俯仰角，场地新增只作用于 Rapier 世界的「等效坡度」。读数新增俯仰角、左右轮转速、左右轮滑移率、左右悬架压缩、平衡力矩与滑撬支反力，并进入 CSV。`check-rover-suspension.mjs` 验证物理（悬挂、质量惯量、滚动阻力、坡度、低附着滑移、差速转向、撞墙、防倾滑撬），`check-rover-suspension-ui.mjs` 在 Edge 中验证模型切换、自平衡读数、CSV、关闭辅助后的倾倒与滑撬支撑。

[演示空间使用说明](outputs/演示空间使用说明.md) · [电机与齿轮试验台](http://localhost:8765/create?example=dyno&stage=world) · [四旋翼自由试飞](http://localhost:8765/create?example=quad&stage=world) · [双轴平衡载物台](http://localhost:8765/create?example=balance&stage=world) · [自由搭建](http://localhost:8765/create?stage=world) · [智能工作间](http://localhost:8765/create?example=room&stage=world) · [小车巡航](http://localhost:8765/car?stage=rover) · [四旋翼演示](http://localhost:8765/create?example=quad&stage=flight) · [机械臂演示](http://localhost:8765/create?example=pca9685&stage=arm) · [水位反馈](http://localhost:8765/create?example=relay&stage=tank)

在新工作区首次构建时，先安装 Node.js 24 LTS并执行下方命令。

~~~powershell
npm ci --prefix work/project-results
node work/build-stocked-workbench.mjs
~~~

测试需要本机 Edge 和 `npm ci --prefix work/.asset-tools`。服务启动后可运行 `node work/.asset-tools/check-remote.mjs` 验证连接权限和端到端遥控，运行 `node work/.asset-tools/check-extension.mjs` 验证无图自定义器件和混合无线输入。

## 首页与账号

在[首页](http://localhost:8765/)可打开空白工作台、我的项目、项目广场和器件库。账号只能用**手机号或邮箱**作为登录身份，注册时设置显示名称，登录后也能修改；显示名称不能登录。本机预览使用独立账号库可以直接注册（不实际发验证码），仅允许从回环地址登录。正式 HTTPS 服务则需配置阿里云短信和/或 Resend 邮箱验证码，注册、验证码登录和找回密码才能使用。访客仍可试用和导出项目，查看项目与账号保存需登录。旧项目可在「我的项目 → 迁移旧项目」中复制到账号。

[运营管理后台](http://localhost:8765/admin) 使用独立密钥，可查看用户、显示名、打码联系方式、项目统计、操作日志，以及按用户统计的 API 调用次数、输入/输出/总 Token、耗时和失败原因。本机首次启动的管理密钥生成在 `%LOCALAPPDATA%\ElectronicsWorkbench\accounts\admin-local-key.txt`，正式环境请单独设置 WORKBENCH_ADMIN_SECRET。完整说明见[账号系统与后台说明](outputs/账号系统与后台说明.md)和[上线说明](work/deploy/上线说明.md)。**GitHub Pages 只是静态预览，不运行 Node/SQLite，因此真实注册、登录和管理后台必须部署完整服务后使用。**

[网站部署说明](work/deploy/上线说明.md) · [部署包](outputs/芯创工坊-网站部署包.zip) · [首页预览](outputs/芯创工坊首页.png)

## 小芯助手

[OLED 笑脸](https://xxli4369-gif.github.io/create/?example=smile)可直接烧录运行。在[测距与步进电机](https://xxli4369-gif.github.io/create/?example=ranging)中问小芯「我要屏幕上能出现一个笑脸」，预览后点「一键填入烧录区」和「烧录并运行」。原示例的曲线会改成表情和距离，低于 200 mm 停止发出步进脉冲的逻辑保持不变。

### 在原程序上修改

在工作台选择目标主控和开发环境，输入需求后点击「生成代码」。例如在测距实验中输入「把停车距离调到 300 毫米，保留测距曲线和串口输出」。展开「对照原程序」核对改动，确认后填入，点击「烧录并运行」。若编辑区或接线已改变，请重新生成。可用「撤销助手写入」恢复原稿。

- 在线修改会按实例编号传递画布器件、实际引脚连线、目标板、开发环境和当前编辑区单文件程序。默认勾选源码共享，可以取消。请先移除密钥、密码和不希望发送的内容，自动检查只能识别部分敏感写法。单次最多 250 个器件、3000 条导线、40000 字符源码和 384 KiB 请求。
- 小芯可在原文中逐处替换，也能返回完整文件。ESP32 30 针板 Arduino IDE 和 PlatformIO Arduino 使用网页解释器检查。自定义程序会短时试运行，内置专用程序执行预检。首次生成的程序出错时，在线助手可携带失败代码和错误额外请求一次修正，可能产生额外模型费用。仍未通过的文件可以预览或下载，不能直接覆盖草稿。
- 试运行按当前输入最多推进 96 次、两个循环，且有指令上限。它无法覆盖后续所有输入、总线交互、机械负载或实物电气条件。其他语言、板型和未建模的外设请通过「实机准备」核对依赖并使用相应工具链验证。
- 断网时仍可在本机对唯一片段执行「把“delay(500);”改成“delay(200);”」一类修改，或使用已支持的实验方案。工作台自动复检在线服务，不会自动重发断线的问题。

打开[创作工作台](https://xxli4369-gif.github.io/create/)，点击小芯直接提问。手机、平板和电脑均可免登录使用。在线问答会发送问题、最近对话、项目器件、接线和开发环境。请勿输入个人信息或 API 密钥。网络异常时仍可使用本地指引。

点击「生成项目」或打开已有项目后，在接线区右下方点击星轨图标，可打开小芯面板。首页和单独的浏览页面不显示助手。用鼠标或手指拖动小芯，浏览器会分别记住窄屏和宽屏的位置。键盘选中小芯时，方向键可微调位置，Home 键可复位。

[查看交互演示](outputs/小芯星轨助手演示.webm) · [查看气象站示例截图](outputs/小芯星轨助手.png)

服务启动后，运行 `node work/.asset-tools/check-pet.mjs` 可测试鼠标、触屏、位置记忆和后台回复提醒。测试用模拟回复，不会调用真实模型。

## 器件正面图

在[新增外围器件](http://localhost:8765/create?library=peripheral482)中可直接查找已配图的型号，也可以单独打开[称重模拟放大板](http://localhost:8765/create?part=weightao)、[噪声强度电压板](http://localhost:8765/create?part=soundlevel)或 [20P 排针](http://localhost:8765/create?part=header20)。[这批 482 款的进度表](outputs/482款外围器件进度.csv)分别记录配图和参数核实情况。[接线点清单](outputs/新增正面图接线点.csv)列出了每个端子的名称、位置和工作台链接。

启动工作台后，可以查看[新配图器件](http://localhost:8765/create?library=fronts)、[全部带图器件](http://localhost:8765/create?library=photos)或[待配图器件](http://localhost:8765/create?library=cards)。选择「看大图与引脚」，点击引脚名称即可在图上定位，点击「添加到画布」即可接线。新增图片由本机工作台按需加载，轻量嵌入预览保留引脚卡。

[配图进度](outputs/器件正面图进度.csv)按可添加的型号统计。[生成记录](outputs/器件正面图提示词.md)提供通过检查的每张原稿的提示词和校验值。生成图用于仿真，丝印和封装可能与具体板卡版本有差异。可交互程度以工作台中的器件说明为准。

- 原稿和提示词在 [work/image-sources](work/image-sources)。未采用的版本单独放在 rejected 子目录。
- [work/front-layouts.mjs](work/front-layouts.mjs) 记录每张图片的接点坐标和画布尺寸。引脚名称与原项目保持一致，确保旧接线可恢复。
- 图像变更后，先执行 `npm ci --prefix work/.asset-tools` 安装所需依赖，再执行 `node work/.asset-tools/prepare-fronts.mjs` 检查原图并生成 WebP，最后执行 `node work/build-stocked-workbench.mjs` 更新网站和清单。
- 服务启动后，用 `node work/.asset-tools/check-fronts.mjs` 检查新增图片、引脚位置和示例，用 `node work/.asset-tools/check-inspect.mjs` 测试电脑和手机尺寸下的大图定位。
