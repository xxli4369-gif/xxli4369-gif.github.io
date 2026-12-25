"""Convert manufacturer GD32 package tables (numbers and names only) to terminal lists.
Input .asset-tools/cache/GD32*.pdf and gd-url.json map document IDs from https://www.gd32mcu.com/en/download/5 .
"""
import pymupdf as fitz
from pathlib import Path
from collections import defaultdict
import re, json
root=Path(__file__).resolve().parent
src=root/'.asset-tools/cache'
urls=json.loads((src/'gd-url.json').read_text(encoding='utf-8-sig'))
out=[]
rejected=[]
for pdf in sorted(src.glob('GD32*.pdf')):
    if pdf.stem not in urls:continue
    series=pdf.stem
    tables=defaultdict(dict)
    sources={}
    last=None
    with fitz.open(pdf) as doc:
        for i in range(8,min(106,len(doc))):
            page=doc[i]
            words=page.get_text('words')
            string=' '.join(w[4] for w in words)
            if i>27 and re.search(r'\b3\.?\s+Functional description\b',string,re.I):break
            if not re.search('Pin Name',string,re.I):continue
            spans=[(a,b,c,d,word) for a,b,c,d,word,*_ in words]
            for j,(a,b,c,d,s) in enumerate(spans):
                if s.lower()!='name' or spans[j-1][4].lower()!='pin':continue
                header=' '.join(w[4] for w in spans[max(0,j-14):j-1])
                m=re.search(r'(GD32\w+)\s+((?:LQFP|QFN|TSSOP|DFN|UFQFPN|SSOP|LQFP_D)\s?(\d+))$',header)
                if not m:m=re.search(r'(GD32\w+)\s+((?:LQFP|QFN|TSSOP|SSOP)\s?(\d+)) pin definitions(?: (?:LQFP|QFN|TSSOP|SSOP)\d+)?$',header,re.I)
                if m and m[1].startswith(series):
                    name,pkg,total=m[1],m[2].replace(' ',''),int(m[3])
                elif last and last[0]==i-1 and b<165 and "definitions" not in header and "BGA" not in header:
                    _,name,pkg,total=last
                    if len(tables[name,pkg,total])>=total:continue
                else:continue
                last=(i,name,pkg,total)
                key=(name,pkg,total)
                ix=next((w for w in spans[j+1:j+6] if w[4].lower() in ('pins','pin') and c-2<w[0]<c+50),None)
                if not ix:continue
                nx=(spans[j-1][0]+c)/2
                px=(ix[0]+ix[2])/2
                edges=[draw['rect'] for draw in page.get_drawings()]
                edges=sorted((r.y0,r.x0,r.x1) for r in edges if r.height<2 and r.x0<nx<r.x1 and r.width<135 and r.y0>d)
                for left,top,right,bottom,num in spans[j+2:]:
                    if abs((left+right)/2-px)>4 or not num.isdigit() or not 1<=int(num)<=total or top<=d:continue
                    box=next((h for h in reversed(edges) if h[0]<top+2),None)
                    if not box:continue
                    y0,x0,x1=box
                    y1=next((y for y,_,_ in edges if y>bottom-2),999)
                    if y1-y0>180:continue
                    values=[w for w in spans if x0<=(w[0]+w[2])/2<x1 and y0<(w[1]+w[3])/2<y1]
                    value=''.join(w[4] for w in values)
                    value=re.sub(r'\(\d+\)','',value).replace('–','-').replace('−','-').replace('‐','-').replace('⁄','/')
                    if not re.fullmatch(r'[a-zA-Z][a-zA-Z0-9_/+.()-]{0,39}',value):continue
                    if int(num) in tables[key] and tables[key][int(num)]!=value:tables[key][int(num)]='conflict'
                    else:tables[key][int(num)]=value
                    sources.setdefault(key,i+1)
    for (name,pkg,total),pins in tables.items():
        if len(pins)!=total or 'conflict' in pins.values() or any(v.endswith('-') for v in pins.values()):
            rejected.append([name,pkg,len(pins),total,[n for n in range(1,total+1) if n not in pins][:6]])
            continue
        out.append([series,name,pkg,'|'.join(f'{n}={pins[n]}' for n in range(1,total+1)),urls[series],sources[name,pkg,total]])
print('GD32 accepted',len(out),'tables from',len({r[0] for r in out}),'families; excluded',len(rejected))
print("Needs review:",rejected)
(root/'gd32-pins.json').write_text(json.dumps(out,ensure_ascii=False,indent=1)+'\n',encoding='utf8')

