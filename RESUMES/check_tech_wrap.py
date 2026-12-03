#!/usr/bin/env python3
"""BULLET_FORMAT_SPEC §16/§18 — micro-wrap check for TECHNOLOGIES rows.

A category row that spills a sliver onto a second line wastes vertical space.
Fix by dropping the least-influential term or abbreviating one (e.g. Weights &
Biases -> W&B). Reads the rendered PDF; character counts do not predict this.
"""
import subprocess,re,glob,os,html,sys
LEFT,RIGHT=52.8,583.0; BOX=RIGHT-LEFT
SEVERE=0.50
ROW=re.compile(r'^[A-Z][A-Za-z&/ ]{2,26}:')
SECT={'Experience','Education','Projects','Leadership','Technical Skills','Technologies','Publications'}
def bands(pdf):
    x=subprocess.run(['pdftotext','-bbox',pdf,'-'],capture_output=True,text=True).stdout
    ws=[]
    for m in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>',x):
        ws.append((float(m.group(2)),float(m.group(1)),float(m.group(3)),html.unescape(m.group(5))))
    ws.sort(); out=[]
    for y,a,b,w in ws:
        if out and abs(y-out[-1][0])<=3.0: out[-1][1].append((a,b,w))
        else: out.append([y,[(a,b,w)]])
    return [(y,min(a for a,_,_ in v),max(b for _,b,_ in v),' '.join(w for _,_,w in sorted(v))) for y,v in out]
sev=0; total=0
for pdf in sorted(glob.glob('outputs/Gogate_Akash_*.pdf')):
    d=os.path.basename(pdf).replace('Gogate_Akash_','').replace('.pdf','')
    if d=='Master_Vault': continue
    rs=bands(pdf)
    for i,(y,xmn,xmx,t) in enumerate(rs):
        ts=t.strip()
        if not ROW.match(ts) or ts.startswith(('Coursework','Relevant Coursework')) or i+1>=len(rs): continue
        ny,nxmn,nxmx,ns=rs[i+1]; ns=ns.strip()
        if not (6<ny-y<16) or ROW.match(ns) or ns in SECT or ns.startswith('•'): continue
        fill=(nxmx-LEFT)/BOX; total+=1
        if fill<SEVERE:
            sev+=1
            print(f"  MICRO-WRAP  {d:<21} {ts.split(':')[0][:18]:<19} {fill*100:5.1f}%  -> {ns[:46]}")
print(f"\n{total} technology rows wrap; {sev} severe (<50%)")
sys.exit(0)
