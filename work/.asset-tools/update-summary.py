"""Refresh coverage totals from generated reports after source verification."""
from pathlib import Path
from collections import Counter
import csv, re
out=Path(__file__).resolve().parents[2]/'outputs'
def rows(file):
    with (out/file).open(encoding='utf-8-sig') as f:
        return list(csv.reader(f))[1:]
docs=rows("厂商资料来源.csv")
refs=rows("器件手册覆盖清单.csv")
total=Counter(r[2] for r in refs)
papers=[r for r in docs if r[1]=="PDF"]
batch=rows("482款外围器件进度.csv")
done=[r for r in batch if r[3]=="已接入"]
counts=Counter(r[7] for r in batch)
pins=rows("新增正面图接线点.csv")
assert sum(int(r[4]) for r in done)==len(pins)
assert len(batch)==482 and len({r[0] for r in batch})==482
assert len(refs)==sum(total.values())
f=out/"器件参数与仿真说明.md"
s=f.read_text(encoding='utf-8-sig')
s=s[:s.index('## 当前覆盖')]+f"""## 当前覆盖

|状态|目录条目|实际含义|
|---|---:|---|
|参数参与计算|{total['参数参与计算']:,}|相关参数用于计算电路读数、测量、能耗、逻辑、运动或输出。具体支持范围见各器件的说明。|
|供电检查|{total['供电检查']:,}|按指定电源引脚和实际网络检查电压，部分器件另有量程检查。|
|资料参考|{total['资料参考']:,}|已关联资料，尚未确认可用于计算的引脚或测试条件。|
|待核实|{total['待核实']:,}|未确认原厂参数。已有的通用仿真仍按原设置运行。|
|合计|{len(refs):,}|包括芯片、系列、开发板、模块、封装和待辨认条目。|

内置资料关联 {len(refs)-total['待核实']:,} 条记录。{len(papers)} 个 PDF 链接按文件内容去重后为 {len(set(r[-1] for r in papers))} 份，另有 {sum(r[1]=='XML' for r in docs):,} 份器件 XML 和 {sum(r[1]=='HTML' for r in docs)} 个厂商规格网页。页码按 PDF 文件的页序计算。可通过[来源记录](厂商资料来源.csv)核对厂商链接和文件摘要。

## 本次 482 款外围器件

[工作台新增正面图](http://localhost:8765/create?library=peripheral482)已接入 {len(done)} 款，已标注 {len(pins)} 个接线点，剩余 {482-len(done)} 款。图片由模型逐张生成，接线点另行标注。模块为参考载板，同一芯片的不同载板可能有不同排针、电源和外围电路。制作实物前请核对具体版本的原理图、封装朝向和丝印。

在 482 款中有 {counts['参数参与计算']} 款参数参与运算，{counts['供电检查']} 款检查电源，{counts['资料参考']} 款关联参考资料，{counts['待核实']} 款参数待核实。图片和模型进度分别记录在[逐项清单](482款外围器件进度.csv)，[接线点清单](新增正面图接线点.csv)按照片左上角为原点记录坐标。

|可以运行的示例|观察方法|
|---|---|
|[74HC08 与门](http://localhost:8765/create?example=hc08&stage=world)|改变 1B 电平，看输出 1Y。浮空输入标记为未知。|
|[2N3904](http://localhost:8765/create?example=2n3904&stage=world) · [AO3400A](http://localhost:8765/create?example=ao3400&stage=world)|切换控制端，比较负载电流。使用手册测试点估算稳态导通，未模拟高频瞬态和完整温度特性。|
|[LD1117](http://localhost:8765/create?example=ld1117&stage=world)|观察 5 V 输入、3.3 V 输出及稳压损耗。压差按测试条件下的典型值近似。|
|[INA3221](http://localhost:8765/create?example=ina3221&stage=world)|三路 R100 分别测量。断开一路，另外两路独立工作。|
|[ACS712](http://localhost:8765/create?example=acs712&stage=world) · [ACS758](http://localhost:8765/create?example=acs758&stage=world)|参考 ±5 A 和 ±200 A 双向版本。交换 IP+ 和 IP−，观察电流方向和 OUT 电压。|

"""+s[s.index('## 串联测流与模拟测温'):]
f.write_text(s,encoding='utf-8')
print(len(done),len(pins),counts,Counter(r[7] for r in done))

