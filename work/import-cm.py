"""Read only the Pin and Signal columns in the Raspberry Pi CM4 and CM5 datasheets."""
from pathlib import Path
import pymupdf as fitz, json,re
root=Path(__file__).resolve().parent
rows=[]
for n in [4,5]:
    file=root/f'.asset-tools/cache/cm{n}.pdf'
    d=fitz.open(file)
    pins={}
    start=None
    for i in range(16,24):
        p=d[i]
        words=p.get_text("words")
        if 'Pin Signal Description' not in ' '.join(w[4] for w in words):continue
        if not start:start=i+1
        x0=next(w[0] for w in words if w[4]=='Pin')
        x1=next(w[0] for w in words if w[4]=='Signal')
        x2=next(w[0] for w in words if w[4]=='Description')
        for x,y,b,h,v,*_ in words:
            if not(x0-9<x<x0+9 and 93<y<765 and v.isdigit() and 1<=int(v)<=200):continue
            text=' '.join(w[4] for w in words if x1-2<w[0]<x2-3 and abs(w[1]-y)<=4)
            if int(v) in pins or not text:raise ValueError((n,i+1,v,text))
            text=text.replace(' (Output)','').replace(' / ','/').replace(' ','_').replace('−','-')
            pins[int(v)]=text
    print(n,len(pins),[a for a in range(1,201) if a not in pins])
    print(' '.join(v for v in set(pins.values()) if not re.match('^(GPIO|GND|MIPI|HDMI|CAM|DSI|Ethernet|SD|PCIe|USB)',v)))
    assert set(pins)==set(range(1,201))
    rows.append([f"Compute Module {n}","|".join(str(k)+"="+pins[k] for k in range(1,201)),f"https://datasheets.raspberrypi.com/cm{n}/cm{n}-datasheet.pdf",start])
(root/'cm-pins.json').write_text(json.dumps(rows,indent=1)+'\n',encoding='utf8')

