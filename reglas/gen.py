#!/usr/bin/env python3
# Genera reglas_indice.json: frases del reglamento (extraer.py) + mapa manual (map1.txt, índices del extractor antiguo) + extras.
# Uso: gen.py frases_nuevas.json frases_viejas.json catalogo.json > reglas_indice.json
import json, sys, re, hashlib
def norm(x): return re.sub(r'\W+',' ',x.lower()).strip()
new=json.load(open(sys.argv[1])); old=json.load(open(sys.argv[2])); cat=json.load(open(sys.argv[3]))
here=__file__.rsplit('/',1)[0]
def parse_map():
    m={}
    for ln in open(here+'/map1.txt'):
        ln=ln.strip()
        if not ln or ln.startswith('#'): continue
        r,c=ln.split(':',1); a,_,b=r.partition('-'); a=int(a); b=int(b or a)
        for i in range(a,b+1): m[i]=c
    return m
mp=parse_map()
extra=[]
for ln in open(here+'/manual_extra.txt'):
    if ln.startswith('#') or not ln.strip(): continue
    sec,ini,codes=ln.strip().split('|',2)
    extra.append((sec,norm(ini),codes))
nold=[norm(x[2]) for x in old]
PIE=re.compile(r'BEAR TRAP — RULES OF PLAY|^© 2026')
def refs(code):
    out=[]
    for c in re.split(r',\s*(?=C\d+|T:|V1?\b|L\b|M\b|D:)',code):
        c=c.strip()
        if re.fullmatch(r'C\d+(#.+)?',c):
            n,_,lab=c[1:].partition('#'); out.append('T:'+cat[int(n)-1]+('#'+lab if lab else ''))
        elif c.startswith('T:'): out.append(c)
        elif c=='V1' or c=='V': out.append('V')
        elif c=='L': out.append('L')
        elif c=='M': out.append('M')
        elif c.startswith('D:'): out.append(c)
        else: raise SystemExit('código desconocido '+c)
    return out
res=[]
for j,(sec,pg,t) in enumerate(new):
    n=norm(t); R=[]; N=False; G=[]
    for s,ini,codes in extra:
        if s==sec and n.startswith(ini): R+=refs(codes)
    for i,o in enumerate(nold):
        if i in mp and len(o)>=30 and len(n)>=30 and not PIE.search(t) and (o in n or n in o):
            c=mp[i]
            if c=='N': N=True
            elif c.startswith('GAP:'): G.append(c[4:])
            else: R+=refs(c)
    if R and sec in ('8.5','8.6','8.6.1','8.6.2','8.6.3'): R.append('M')   # modelo independiente del combate (oráculo 23)
    R=list(dict.fromkeys(R))
    if R: est='cubierta'
    elif G: est='hueco'
    elif N or sec.split('.')[0] in ('0','1') or sec=='2.1' or not R: est='no_normativa'
    e={'n':j,'sec':sec,'pag':pg,'h':hashlib.sha1(n.encode()).hexdigest()[:12],'ini':' '.join(t.split()[:6]),'estado':est}
    if R: e['pruebas']=R
    if G: e['nota']='; '.join(G)
    res.append(e)
json.dump({'version':1,'dudas':json.load(open(here+'/dudas.json')),'fuente':'BearTrap_Rulebook_WEB1.pdf págs. 1-16','frases':res},sys.stdout,ensure_ascii=False,indent=0)
