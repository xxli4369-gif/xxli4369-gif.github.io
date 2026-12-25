from pathlib import Path
import json,re,pymupdf as fitz
cache=Path(__file__).parent/'cache'
d=cache/'official'
out=cache/'digest'
out.mkdir(exist_ok=True)
for p in [*cache.glob('RA*.pdf'),*cache.glob('GD*.pdf'),*d.glob('*.pdf')]:
    dest=out/(p.stem.upper()+'.json')
    if dest.exists():continue
    try:
        with fitz.open(p) as pdf:
            pages=[' '.join(page.get_text().split()) for page in pdf.pages(stop=min(len(pdf),4 if p.stem.startswith('msp') else 26))]
            dest.write_text(json.dumps(pages,ensure_ascii=False),'utf-8')
    except Exception as e:print(p.name,str(e)[:80])
