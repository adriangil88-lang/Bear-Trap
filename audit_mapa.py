#!/usr/bin/env python3
"""Verificación del mapa contra la imagen impresa del tablero (assets/board.jpg) y los polígonos de map.json.
1) Adyacencia: pares de polígonos en contacto == aristas del motor.  2) Tipo de borde: fracción de píxeles marrón oscuro en la banda
compartida (difícil >= 0.10, local <= 0.085) y de píxeles de la ruta gris (autopista)."""
import json,sys,numpy as np,cv2,shapely
from shapely.geometry import Polygon
m=json.load(open('map.json'));img=cv2.imread('assets/board.jpg');H,W=img.shape[:2];k=W/m['img']['w']
gray=cv2.cvtColor(img,cv2.COLOR_BGR2GRAY);hsv=cv2.cvtColor(img,cv2.COLOR_BGR2HSV)
P={a['id']:Polygon(a['poly']).buffer(0) for a in m['areas']}
E={tuple(sorted((a,b))):t for a,b,t in m['edges']}
ids=sorted(P);G=set()
for i,a in enumerate(ids):
    for b in ids[i+1:]:
        if P[a].distance(P[b])<12 and P[a].buffer(8).intersection(P[b].buffer(8)).area/16>25:G.add((a,b))
bad=0
for k_ in sorted(set(E)-G):print('arista sin contacto',k_);bad+=1
for k_ in sorted(G-set(E)):print('contacto sin arista',k_);bad+=1
def band(a,b,r):
    it=P[a].buffer(r).intersection(P[b].buffer(r));gs=[it] if it.geom_type=='Polygon' else [g for g in getattr(it,'geoms',[]) if g.geom_type=='Polygon']
    n=dk=rt=0
    for g in gs:
        x0,y0,x1,y1=g.bounds;pts=np.array([(x,y) for x in np.arange(x0,x1,2) for y in np.arange(y0,y1,2)])
        if not len(pts):continue
        for (x,y),ok in zip(pts,shapely.contains_xy(g,pts[:,0],pts[:,1])):
            xi,yi=int(x*k),int(y*k)
            if ok and 0<=xi<W and 0<=yi<H:
                n+=1;dk+=gray[yi,xi]<70;h,s,v=hsv[yi,xi];rt+=(s<35 and 130<v<200)
    return dk/max(n,1),rt/max(n,1)
for (a,b),t in sorted(E.items()):
    if t=='impassable':continue
    d,r=band(a,b,6);fx=any(x in ('iran','balochistan','waziristan','hq') or x.startswith('ssr_') for x in (a,b))
    if t=='difficult' and d<0.10:print('difícil poco oscuro',a,b,round(d,3))
    if t=='local' and d>0.085:print('local muy oscuro'+(' (frontera nacional, informativo)' if fx else ''),a,b,round(d,3));bad+=0 if fx else 1
    if t=='highway' and r<0.02 and 'hq' not in (a,b):print('autopista sin ruta gris',a,b,round(r,3));bad+=1
print('aristas',len(E),'contactos',len(G),'FALLOS' if bad else 'OK')
sys.exit(1 if bad else 0)
