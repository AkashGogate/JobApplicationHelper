#!/usr/bin/env python3
"""BULLET_FORMAT_SPEC §18 — verify compiled resumes against the RENDER, not effWidth.

Checks, per domain resume PDF:
  * page count (1 page, except where a domain is knowingly multi-page)
  * bullets that wrapped to a second line
  * line-2 fill band for wrapped bullets: target 75-80%, hard floor 50% (§16)

Usage: python3 check_render.py [Domain ...]
"""
import subprocess, sys, glob, os, re
from collections import defaultdict

LEFT, RIGHT = 52.8, 583.0          # §18 measured constants
BOX = RIGHT - LEFT                 # 530.2pt
TARGET_LO, TARGET_HI = 0.75, 0.80  # §18 line-2 target
HARD_FLOOR = 0.50                  # §16 micro-wrap violation
SPILL_RISK = 0.93                  # above this, a third line is close

def rows(pdf):
    """Reconstruct visual lines. §16: group words into y-bands with 3pt tolerance —
    pdftotext emits the bullet glyph on its own row ~1pt off, so ungrouped rows
    make every continuation line look like a bullet marker."""
    x = subprocess.run(['pdftotext','-bbox',pdf,'-'],capture_output=True,text=True).stdout
    words=[]
    for m in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>', x):
        words.append((float(m.group(2)), float(m.group(1)), float(m.group(3)), m.group(5)))
    words.sort()
    bands=[]
    for y,xmn,xmx,w in words:
        if bands and abs(y - bands[-1][0]) <= 3.0:
            bands[-1][1].append((xmn,xmx,w))
        else:
            bands.append([y,[(xmn,xmx,w)]])
    out=[]
    for y,v in bands:
        v.sort()
        out.append((y, min(a for a,_,_ in v), max(b for _,b,_ in v), ' '.join(w for _,_,w in v)))
    return out

def pages(pdf):
    o = subprocess.run(['pdfinfo',pdf],capture_output=True,text=True).stdout
    return int([l.split()[-1] for l in o.splitlines() if l.startswith('Pages')][0])

def main():
    want = set(sys.argv[1:])
    issues = 0
    for pdf in sorted(glob.glob('outputs/Gogate_Akash_*.pdf')):
        d = os.path.basename(pdf).replace('Gogate_Akash_','').replace('.pdf','')
        if d == 'Master_Vault' or (want and d not in want): continue
        pg = pages(pdf)
        rs = rows(pdf)
        notes = []
        SECTIONS = {'Education','Experience','Projects','Leadership','Technical Skills',
                    'Technologies','Publications','Certifications'}
        for i,(y,xmn,xmx,t) in enumerate(rs):
            if i+1 >= len(rs): continue
            # §16: only bullet content is in scope. Line 1 must itself be a bullet.
            if '\u2022' not in t: continue
            ny,nxmn,nxmx,nt = rs[i+1]
            if not (6 < ny-y < 16): continue
            # No line-1 fill gate: a long word can force an early break, and the
            # continuation is still a continuation.
            ns = nt.strip()
            # structural lines are never continuations: next bullet, section header,
            # job-title/date row, or a skills/coursework row
            if '\u2022' in ns or ns in SECTIONS: continue
            if re.search(r'(20\d\d|Present)\s*$', ns) or '|' in ns: continue
            if re.match(r'^[A-Z][A-Za-z&; ]{2,28}:', ns): continue
            fill = (nxmx-LEFT)/BOX
            tag = ('MICRO-WRAP \u00a716' if fill < HARD_FLOOR else
                   'spill risk'          if fill > SPILL_RISK else
                   'ok'                  if TARGET_LO <= fill <= TARGET_HI else
                   'outside 75-80%')
            if tag != 'ok': notes.append((fill, tag, t[:58], nt[:44]))
        bad = pg != 1 or any(n[1].startswith('MICRO') or n[1]=='spill risk' for n in notes)
        print(f"{d:<21} pages={pg}  wrapped={len(notes)}{'   <-- CHECK' if bad else ''}")
        for fill,tag,a,b in notes:
            print(f"     {fill*100:5.1f}%  {tag:<15} {a}...")
            print(f"              -> {b}")
        issues += (1 if pg!=1 else 0) + sum(1 for n in notes if n[1].startswith('MICRO') or n[1]=='spill risk')
    print("\nALL CLEAN" if issues==0 else f"\n{issues} issue(s)")
    return 0

sys.exit(main())
