"""Audit local evidence after building the workbench, without uploading any project."""
from pathlib import Path
from collections import defaultdict,Counter
from hashlib import sha256
from urllib.parse import unquote
from zipfile import ZipFile
import csv,json
tools=Path(__file__).resolve().parent
root=tools.parent
out=root.parent/'outputs'
cache=tools/'cache'
def data(file):return json.loads(file.read_text('utf-8-sig'))
lookup={v:k.lower() for p in tools.glob('official-*.json') for k,v in data(p).items()}
lookup.update({v:k.lower() for k,v in data(cache/'gd-url.json').items()})
lookup.update({r[3]:r[0].lower() for r in data(root/'ra-pins.json')})
files={f.stem.lower():f for folder in [cache,cache/'official'] for f in folder.iterdir() if f.suffix in ['.pdf','.html']}
with (out/'器件手册覆盖清单.csv').open(encoding='utf-8-sig') as f:
    rows=list(csv.reader(f))[1:]
catalog=data(root/'project-results/catalog.json')
assert len(rows)==len(catalog) and all(row[0]==item[0] and row[2]==item[9] for row,item in zip(rows,catalog))
evidence={}
links=defaultdict(set)
with ZipFile(cache/'st-pin-full.zip') as archive:
    for key,name,use,vendor,model,kind,label,note,source,page,xml in rows:
        if not source:
            assert use=='待核实'
            continue
        for url in filter(None,[source,xml]):
            links[url].add(key)
            if url in evidence:continue
            if url.startswith('https://github.com/STMicroelectronics/STM32_open_pin_data/'):
                part=unquote(url.split('/mcu/')[1])
                raw=archive.read('STM32_open_pin_data-master/mcu/'+part)
                assert b'<Mcu ' in raw
                ext='XML'
            else:
                file=files[lookup[url]]
                raw=file.read_bytes()
                ext='PDF' if page else 'HTML'
                assert (raw[:4]==b'%PDF')==(ext=='PDF'),url
                if page:assert b'%%EOF' in raw[-2048:],url
                else:assert b'html' in raw[:1024].lower()
            evidence[url]=(vendor,ext,sha256(raw).hexdigest())
with (out/'厂商资料来源.csv').open('w',encoding='utf-8-sig',newline='') as f:
    w=csv.writer(f)
    w.writerow(['厂商','格式','引用条目数','原文链接','本次核对文件 SHA-256'])
    for url,(vendor,ext,digest) in sorted(evidence.items(),key=lambda a:a[1][:2]+(a[0],)):
        w.writerow([vendor,ext,len(links[url]),url,digest])
print(Counter(v[1] for v in evidence.values()),'unique PDF content',len(set(v[2]for v in evidence.values() if v[1]=='PDF')))
print(Counter(r[2]for r in rows))
print('supported dynamic base',Counter(r[3]for r in rows if r[2]=='参数参与计算'))

