"""Offline build step after fetching official documents and running digest-pdf.py.
Use the current built catalog and the same vendor XML/DFP files as the pin importer."""
import json, re, zipfile
from pathlib import Path
from collections import Counter
from urllib.parse import quote
from xml.etree import ElementTree as ET

tools=Path(__file__).resolve().parent
cache=tools/'cache'
root=tools.parent
def read(p):return json.loads(p.read_text('utf-8-sig'))
catalog=read(root/'project-results/catalog.json')
def pages(k):return read(cache/'digest'/(k.upper()+'.json'))
specs={}
def add(key,**data):
    assert key not in specs,key
    if data.get('vmin'):assert 0<data['vmin']<data['vmax']<20,key
    assert data['url'].startswith('https://')
    specs[key]={k:v for k,v in data.items() if v is not None}
def first(text,pat):
    m=re.search(pat,text,re.I)
    if m:return int(m[1])
def stpdf():
    extra={}
    for model,url in read(tools/'official-st.json').items():
        k=model.upper()
        if not k.startswith('STM') or not (cache/'digest'/(k+'.json')).exists():continue
        data=pages(k)
        if k not in ' '.join(data[:2]).upper():continue
        for n,s in enumerate(data[:2],1):
            m=re.search(r'(?:(?:Voltage range: )?(1\.71|1\.7|2\.0) V? ?to (3\.6) V)(?: (?:power supply|application supply|– Power|– Separate|• -40|– Temp))',s)
            if m:
                extra[k]=dict(kind='系列手册 + 器件数据',url=url,page=n,vmin=float(m[1]),vmax=float(m[2]),condition='主电源范围。独立供电域、电源时序和频率条件需另行核对。')
                break
    return extra
def stxml():
    extra=stpdf()
    lookup={}
    with zipfile.ZipFile(cache/'st-pin-full.zip') as z:
        for path in z.namelist():
            if not re.fullmatch(r'[^/]+/mcu/STM32[^/]+\.xml',path):continue
            xml=ET.fromstring(z.read(path))
            ref=xml.get('RefName')
            v=xml.find('{*}Voltage')
            if not ref:continue
            url='https://github.com/STMicroelectronics/STM32_open_pin_data/blob/master/mcu/'+quote(Path(path).name)
            fields=dict(vendor='ST',kind='厂商器件数据',model=ref,url=url,pkg=xml.get('Package'),core=xml.findtext('{*}Core'))
            if v is not None and v.get('Min') and v.get('Max') and float(v.get('Min'))>0:fields.update(vmin=float(v.get('Min')),vmax=float(v.get('Max')))
            if ref[:9] in extra and (not fields.get('vmin') or ref=='STM32F103C(8-B)Tx'):fields.update(xml=url,**extra[ref[:9]])
            m=re.search(r'\(([^)]+)\)',ref)
            variants=[ref[:m.start()]+c+ref[m.end():] for c in m[1].split('-')] if m else []
            for i,name in enumerate([ref,*variants]):
                params=fields.copy()
                for k,key in [('Flash','flash'),('Ram','ram'),('Frequency','clock')]:
                    arr=[node.text for node in xml.findall('{*}'+k)]
                    if not arr or not all(a and a.isdecimal() for a in arr):continue
                    if len(set(arr))==1:params[key]=int(arr[0])
                    elif i and len(arr)==len(variants):params[key]=int(arr[i-1])
                lookup[name]=params
    for key,name,*_ in catalog:
        if not name.startswith('STM32'):continue
        p=lookup.get(name) or lookup.get(re.sub(r'([TUPHIY])6([A-Z]?)$',r'\1x\2',name))
        if p and (p.get('vmin') or p.get('flash') or p.get('ram') or p.get('core')):add(key,**p)
def gdra():
    gd=read(cache/'gd-url.json')
    ra={r[0]:r[3] for r in read(root/'ra-pins.json')}
    ra.update({k.upper():v for k,v in read(tools/'official-ra.json').items()})
    renesas={device.get('Dname'):f.get('Dfamily').split()[0] for f in ET.parse(cache/'ra-pack.pdsc').iter('family') for device in f.iter('device')}
    for pdf in sorted((cache/'digest').glob('*.json')):
        k=pdf.stem
        if k not in gd and k not in ra:continue
        data=pages(k)
        if k not in ''.join(data[:2]).upper().replace(' ',''):continue
        for n,s in enumerate(data,1):
            pattern=r'device operates from (?:a )?' if k in gd else r'Operating Voltage .{0,6}VCC: *'
            m=re.search(pattern+r'(\d+\.\d+) *V? to (\d+\.\d+) *V',s,re.I)
            if not m:continue
            f=first(s,r'core operating at (?:up to )?(\d+) MHz') if k in gd else first(data[0],r'Maximum operating frequency: *(\d+) MHz')
            for key,name,*_ in catalog:
                if not ((k in gd and re.fullmatch(k+r'(?:[A-Z0-9x]{1,5})?(?: [A-Z0-9/]+)?',name)) or (k in ra and (name==k or renesas.get(name)==k or name.startswith(k+' ')))):continue
                add(key,vendor='GigaDevice' if k in gd else 'Renesas',kind='系列手册',model=k,url=gd.get(k) or ra[k],page=n,vmin=float(m[1]),vmax=float(m[2]),clock=f,condition='系列供电范围，最高频率还受供电和工作模式限制。')
            break
def active_load(text):
    # Extract only complete operating conditions. Power modes or clocks are
    # not inferred from the user's source code.
    for pattern,mhz,volts in [
        (r'(\d+) [µμ]A/MHz (?:\(typical\) )?at 8 MHz, 3(?:\.0)? V, flash program execution',8,3),
        (r'active mode(?: \(am\))?[: .–-]+(\d+) [μµ]A at 1 MHz, 2\.2 V',1,2.2)
    ]:
        m=re.search(pattern,text,re.I)
        if m:
            ua=int(m[1])*mhz
            return dict(microamps=ua,atVolts=volts,condition=f'活动模式 {mhz} MHz、{volts} V 下 {ua} μA。按电压比例估算参考负载，未跟踪程序时钟、睡眠和外设。')
    return dict(condition='电源范围。写入 Flash 和高速运行另有最低电压要求。')
def ti():
    for model,url in read(tools/'official-ti.json').items():
        k=model.upper()
        if not (cache/'digest'/(k+'.json')).exists():continue
        data=pages(k)
        text=' '.join(data).upper()
        if k not in text:continue
        m=re.search(r'(?:Supply[- ]Voltage(?: Range)?[: (]+|Primary Supply.{1,50}External Supply: )(\d(?:\.\d+)?) *V? *(?:down to|to|–|-) *(\d\.\d+) *V',data[0],re.I)
        if not m:continue
        lo,hi=sorted([float(m[1]),float(m[2])])
        if hi!=3.6 or lo not in (1.8,2):continue
        for key,name,*_ in catalog:
            if name.startswith(k+'I') or name==k:
                add(key,vendor='TI',model=k,url=url,page=1,kind='型号手册',vmin=lo,vmax=hi,**active_load(data[0]))
stxml()
gdra()
ti()
output=root/'controller-specs.json'
if output.exists():
    missing=set(read(output))-set(specs)
    if missing:raise RuntimeError('Some verified records would be lost. Check cached files: '+str(sorted(missing)[:5]))
output.write_text(json.dumps(specs,ensure_ascii=False,separators=(',',':'),sort_keys=True),'utf8')
print(Counter(p['vendor'] for p in specs.values()))
print('STM missing', [name for key,name,*_ in catalog if name.startswith('STM32') and key not in specs][:46])
print('TI ranges', Counter((p['vmin'],p['vmax']) for p in specs.values() if p['vendor']=='TI'))

