#!/usr/bin/env python3
# Extrae las frases del reglamento (págs. 1-16, sin solitario) por columnas. Uso: extraer.py reglamento.pdf > frases.json
import sys, re, json, fitz
H1 = re.compile(r'^(\d{1,2}\.\d(?:\.\d{1,2})?)\s+([A-Z][^.]{2,60})$')
H0 = re.compile(r'^(\d{1,2}\.0)\s+([A-Z ]{4,})$')
def bloques(pdf):
    d = fitz.open(pdf); out = []
    for pn in range(min(16, len(d))):
        pg = d[pn]; w = pg.rect.width
        bl = [b for b in pg.get_text('blocks') if b[6] == 0]
        izq = sorted([b for b in bl if b[0] < w/2 - 15], key=lambda b: b[1])
        der = sorted([b for b in bl if b[0] >= w/2 - 15], key=lambda b: b[1])
        for b in izq + der:
            t = ' '.join(b[4].split())
            if t: out.append([pn + 1, t])
    return out
def frases(bl):
    sec = '0'; out = []
    for pn, t in bl:
        m = H0.match(t) or H1.match(t)
        if m: sec = m.group(1); continue
        for s in re.split(r'(?<=[.!?])\s+(?=[A-Z])', t):
            if len(s.split()) >= 5: out.append([sec, pn, s.strip()])
    return out
if __name__ == '__main__':
    json.dump(frases(bloques(sys.argv[1])), sys.stdout, ensure_ascii=False)
