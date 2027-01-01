# 课程电路与验收

从学习中心选择「工作台 · 接线实验」。初始画布放置本课器件并留空导线。按实验手册连接端子，在课程 C 编辑器中填写赋值语句，点击「烧录并运行」。输出行可展开查看读数，显示「波形」时还有时间游标。进入预测练习的学生可用实验助教采样写回本轮记录。

## 模型边界

- 原有 97 节单片机实验沿用寄存器或教学外设模型。其余 95 节默认进入 ESP32 接线实验。旧工程保留原先的量值源程序，新建公式练习可使用 `mode=calc`。
- `project-results/study-bench.js` 将新增的 95 节按课程 ID 关联到电路。66 节由电路、传感器、时序或控制模型提供目标读数。29 节同时检查通电行为和设计计算。比如焊盘间距由设计参数计算，电路仅检验接口回读，不能用来证明制造合格。
- `course-circuits.js` 读取画布的实际节点。直流求解只覆盖课内建模支路和支持的附加电阻。LED 支路按课堂指定的正向压降和动态电阻近似。RC 采用一阶阶跃响应，电机假设没有失步或堵转，通信课计算理想时序。虚拟仪表、电调和故障隔离模块提供教学端子。示波曲线来自模型，不含实测噪声。
- `chip-practice.js` 检查指定电路连接与程序版本。课程 C 仅支持手册列出的输入、赋值、数学函数与表达式。外设初始化由教学环境提供，虚拟烧录不会生成实机固件。导出实机程序前需重新核对实际开发板、库、额定电压、限流与时序。

## 修改与测试

在仓库根目录运行以下命令。浏览器测试需要本机工作台服务和 Edge，默认端口为 8789，可通过 TEST_BASE 和 EDGE_PATH 调整。

```powershell
node work/build-stocked-workbench.mjs
node work/.asset-tools/check-course-circuits.mjs
node work/.asset-tools/check-engineering.mjs
$env:TRIAL_ROUTES="1"
node work/.asset-tools/check-course-routing.mjs
node work/.asset-tools/check-lesson-handoffs.mjs
node work/.asset-tools/check-lab-tutor.mjs
```

电路单元测试在课程指定的理想接线下遍历输入点，另检查悬空、反向截止和电源冲突。浏览器回归使用工作台真实控件检查接线、程序、采样与课程回写。自动接线或使用参考程序会记为已求助。参数扫描和浏览器测试均不替代硬件实测。
