# Oráculo 11: el juego ENTREGADO (HTML) frente al motor auditado (src). Mismas partidas (política aleatoria determinista, semillas 1..N) ejecutadas con
# el motor de Node y con la clase Game que lleva dentro el HTML minificado; deben coincidir en todo: resultado, turnos, Fatiga, Control, decisiones y
# huella del registro completo. Si el empaquetado (esbuild/minificado) cambiara el comportamiento, se vería aquí.
# Uso: python3 audit_build.py N semilla0 fichero.html [fichero2.html ...]
import asyncio,sys,json,subprocess
from playwright.async_api import async_playwright
N,S0=int(sys.argv[1]),int(sys.argv[2]);files=sys.argv[3:]
subprocess.run(['node','/home/claude/bt/audit_build_node.js',str(N),str(S0)],check=True)
src=json.load(open('/tmp/ab/src.json'));agent=open('/home/claude/bt/audit_build_agent.js').read()
async def main():
    bad=0
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for f in files:
            pg=await b.new_page(viewport={'width':900,'height':600});errs=[]
            pg.on('pageerror',lambda e:errs.append(str(e)[:200]))
            await pg.goto('file://'+f);await pg.wait_for_timeout(2500)
            await pg.evaluate("document.querySelector('#nw')?.click()");await pg.wait_for_timeout(800);await pg.evaluate("document.querySelector('#go')?.click()");await pg.wait_for_timeout(1500)
            ok=await pg.evaluate("!!(window.__g&&window.__g.constructor)")
            if not ok: print('FALLO',f,'no se pudo obtener la clase Game del juego entregado');bad+=1;continue
            await pg.add_script_tag(content=agent)
            res=await pg.evaluate("async([n,s0])=>{const G=window.__g.constructor,o=[];for(let i=0;i<n;i++)o.push(await window.__AB.play(G,s0+i,200000));return o}",[N,S0])
            diffs=0
            for a,c in zip(src,res):
                if json.dumps(a,sort_keys=True)!=json.dumps(c,sort_keys=True):
                    diffs+=1
                    if diffs<=5:print('DIFERENCIA',f.split('/')[-1],'semilla',a['seed'],{k:(a[k],c[k]) for k in a if a[k]!=c[k]})
            tot={}
            for a in src:
                for k,v in a['ks'].items():tot[k]=tot.get(k,0)+v
            import re,glob
            allk=set()
            for fn in glob.glob('/home/claude/bt/src/*.js'):allk|=set(re.findall(r"ask\((?:S|I|side|opp|s|def|att|loser|winner|other\(side\)),'([a-z_0-9A-Z]+)'",open(fn).read()))
            unseen=sorted(allk-set(tot))
            OTRO={'art_lash':'audit_play.js (reposición 8.6.4)','cia_elim':'audit_react.js','react_cia':'audit_react.js / audit_cards.js','react_cia_air':'audit_react.js','react_ebp':'audit_react.js','react_russian':'audit_react.js','react_landmines':'audit_react.js','react_identity_c':'audit_react.js','spetsnaz_dest':'audit_react.js','react_identity':'audit_react.js','react_media':'audit_react.js','react_warlords':'audit_react.js','warlord_place':'audit_react.js','warriors_target':'audit_react.js / audit_oracles3.js'}
            for k in unseen:
                if k not in OTRO:print('FALLO tipo de decisión sin cobertura en ninguna auditoría:',k);bad+=1
                else:print('  (límite documentado) '+k+' no aparece en estas partidas; lo verifica',OTRO[k])
            print('COBERTURA de decisiones:',len(tot),'de',len(allk),'tipos vistos; sin ver:',', '.join(unseen))
            print(f.split('/')[-1],':',len(res),'partidas;',diffs,'diferencias;',len(errs),'errores de página')
            bad+=diffs+len(errs);await pg.close()
        await b.close()
    sys.exit(1 if bad else 0)
asyncio.run(main())
