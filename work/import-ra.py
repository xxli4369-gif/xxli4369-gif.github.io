"""Read top-view Renesas RA pin diagrams. Keep only full, sequential, unambiguous pin sets."""
import pymupdf as fitz, re, json
from pathlib import Path
from collections import defaultdict
root=Path(__file__).resolve().parent
cache=root/'.asset-tools/cache'
results=[]
for file in sorted(cache.glob('RA*.pdf')):
    if file.stat().st_size<10000:continue
    series=file.stem
    doc=fitz.open(file)
    counts=defaultdict(int)
    for index in range(8,min(44,len(doc))):
        page=doc[index]
        words=page.get_text('words')
        s=" ".join(w[4] for w in words)
        if series not in s or not re.search('pin assignment',s,re.I):continue
        m=list(re.finditer(r'Pin assignment for (?:(\d+)-pin (LQFP|QFN)|((?:LQFP|HWQFN|QFN)(?:\s*/\s*(?:HWQFN|QFN))?) (\d+)-pin)',s,re.I))
        if not m:continue
        bottom=0
        captions=sorted(y for x,y,r,b,t,*_ in words if t.lower()=='assignment' and 110<y<773 and x<228)
        for k,g in enumerate(m):
            if len(m)>1 and len(captions)!=len(m):continue
            top=bottom if bottom else 96
            bottom=captions[k] if len(m)==len(captions) else 778
            count=int(g[1] or g[4])
            if count%4:continue
            pkg=(g[2] or g[3]).replace(' ','').upper()
            labs=[]
            nums=defaultdict(list)
            for x,y,r,b,t,*_ in words:
                u,v=(x+r)/2,(y+b)/2
                if not top<v<bottom-1:continue
                if t.isdigit() and 1<=int(t)<=count:
                    nums[int(t)].append((u,v))
                elif re.fullmatch(r'(?:P[A-Z0-9]\d\d|V[A-Z]|XTAL|EXTAL|XCIN|XCOUT|ANIN|ANIP|AREGC|SBIAS|ADREG|RES|NC|MD|AV|USB|NMI|[A-Z]REF)[A-Za-z0-9+/_().-]*',t) and len(t)<42:
                    labs.append((u,v,t))
            if len(nums)!=count:continue
            # The numerals surrounding each edge form four straight, equally-spaced rows.
            row=[]
            for i in range(1,count+1):
                candidates=nums[i]
                if len(candidates)==1:row.append(candidates[0]);continue
                def cost(pt):
                    return sum(min(((pt[0]-x)**2+(pt[1]-y)**2)**.5 for x,y in nums[z]) for z in [(i-2)%count+1,i%count+1])
                row.append(min(candidates,key=cost))
            cx=sum(u for u,v in row)/count
            cy=sum(v for u,v in row)/count
            used=set()
            pins=[]
            for n,(u,v) in enumerate(row,1):
                side=abs(u-cx)>abs(v-cy)
                def score(t):
                    x,y,_=t
                    if side:
                        if abs(y-v)>3.6 or (x-u)*(u-cx)<=0 or abs(x-u)>90:return 999
                        return abs(y-v)*10+abs(x-u)
                    if abs(x-u)>3.6 or (y-v)*(v-cy)<=0 or abs(y-v)>90:return 999
                    return abs(x-u)*10+abs(y-v)
                best=min(labs,key=score,default=None)
                if best is None or score(best)>=999 or best in used:
                    pins.append("?")
                else:
                    pins.append(best[-1]);used.add(best)
            if "?" in pins or not any(v.startswith('VSS') for v in pins) or not any(v.startswith('VCC') for v in pins):
                if pins.count('?')<=5:print("skip",series,index+1,pkg,count,[i+1 for i,v in enumerate(pins) if v=='?'])
                continue
            variant=re.match(r' (\d+) ch',s[g.end():])
            tag=pkg+str(count)+(" "+variant[1]+"ch" if variant else "")
            counts[tag]+=1
            slug=("renesas-" if series=="RA2A1" else "")+series.lower()+"-group-datasheet"
            results.append([series,tag,'|'.join(str(n+1)+'='+pin for n,pin in enumerate(pins)),"https://www.renesas.com/en/document/dst/"+slug,index+1])
    print(series,dict(counts))
(root/'ra-pins.json').write_text(json.dumps(results,indent=1)+'\n',encoding='utf8')

