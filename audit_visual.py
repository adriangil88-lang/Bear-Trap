import asyncio,sys
from playwright.async_api import async_playwright
import json
W,H,tag=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':W,'height':H})
        errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:300]));pg.on('console',lambda m:errs.append(m.text[:200]) if m.type=='error' else None)
        await pg.goto('file:///home/claude/bt/dist/BearTrap_standalone.html');await pg.wait_for_timeout(2500)
        await pg.evaluate("document.querySelector('#nw')?.click()");await pg.wait_for_timeout(1200);await pg.evaluate("document.querySelector('#go')?.click()");await pg.wait_for_timeout(1500)
        VIS={};DRAG=[]
        shots=0;maps=0;confirm=0;stk=False;seen=set()
        import time;T0=time.time()
        for i in range(700):
            if time.time()-T0>int(sys.argv[4]) if len(sys.argv)>4 else False:break

            # --- medición visual (oráculo 23) ---
            m=await pg.evaluate("""(()=>{const o=[];const vw=innerWidth,vh=innerHeight;
              if(document.documentElement.scrollWidth>vw+1)o.push('desborde horizontal de la página '+document.documentElement.scrollWidth+'>'+vw);
              const bx=document.querySelector('#modal.on .box');
              if(bx){const r=bx.getBoundingClientRect();const key='modal:'+(bx.querySelector('h2,h3')?.textContent||'').slice(0,40);
                if(r.left<-1||r.top<-1||r.right>vw+1||r.bottom>vh+1)o.push(key+' fuera de pantalla '+[r.left,r.top,r.right,r.bottom].map(Math.round));
                // texto que se sale de su caja
                for(const e of bx.querySelectorAll('*')){if(e.closest('.rz,.gb'))continue;const s=getComputedStyle(e);if(s.display==='none'||s.visibility==='hidden')continue;const q=e.getBoundingClientRect();if(q.width&&(q.right>r.right+2||q.left<r.left-2)&&!e.closest('[style*="overflow"]')&&s.position!=='fixed'&&getComputedStyle(bx).overflowX!=='auto'&&getComputedStyle(bx).overflowX!=='scroll'){o.push(key+' texto/elemento se sale de la caja: <'+e.tagName.toLowerCase()+'> '+(e.textContent||'').slice(0,30));break}}
                return {k:key,o,gb:!!bx.querySelector('.gb'),w:Math.round(r.width),h:Math.round(r.height)}}
              const p=document.querySelector('#panel');if(p&&p.offsetParent!==null){const r=p.getBoundingClientRect();if(r.right>vw+1||r.bottom>vh+1||r.left<-1)o.push('panel fuera de pantalla '+[r.left,r.top,r.right,r.bottom].map(Math.round));return {k:'panel',o}}
              return null})()""")
            if m:
                key=m['k']
                if key not in VIS:
                    VIS[key]=m['o']
                    if key.startswith('modal') and m.get('gb') and len([k for k in VIS if k.startswith('modal')])<=4:
                        # arrastre: el modal debe moverse con el gesto y no salir del todo
                        box=await pg.query_selector('#modal.on .box .gb')
                        bb=await box.bounding_box()
                        await pg.mouse.move(bb['x']+20,bb['y']+8);await pg.mouse.down();await pg.mouse.move(bb['x']+60,bb['y']+50,steps=4);await pg.mouse.up()
                        b2=await (await pg.query_selector('#modal.on .box')).bounding_box()
                        if abs(b2['x']-bb['x'])<20 and abs(b2['y']-bb['y'])<20: VIS[key].append('el arrastre no mueve la ventana')
                        else: DRAG.append(key)
            if await pg.query_selector('#cbar #cy'):
                if shots<3 and maps>=1+shots*3:
                    await pg.screenshot(path=f'/tmp/ui_{tag}_bar{shots}.png');shots+=1
                await pg.evaluate("document.querySelector('#cy')?.click()");confirm+=1;await pg.wait_for_timeout(250);continue
            if await pg.query_selector('#modal.on #ok'):
                if 'card' not in seen and await pg.query_selector('#modal .ho'):
                    seen.add('card');await pg.screenshot(path=f'/tmp/ui_{tag}_card.png')
                await pg.evaluate("document.querySelector('#ok')?.click()");await pg.wait_for_timeout(150);continue
            if await pg.query_selector('#cf'):
                for t in range(10):
                    if not await pg.query_selector('#cf.off'):break
                    its=await pg.query_selector_all('.it:not(.sel)')
                    if not its:break
                    await its[0].evaluate('e=>e.click()');await pg.wait_for_timeout(40)
                await pg.evaluate("document.querySelector('#cf')?.click()");await pg.wait_for_timeout(150);continue
            if await pg.query_selector('#modal.on .grid [data-j]'):
                await pg.evaluate("document.querySelector('#modal [data-j]')?.click()");await pg.wait_for_timeout(150);continue
            vis=await pg.is_visible('#panel')
            if vis:
                info=await pg.evaluate("""(()=>{const s=window.__scene;const hl=s.hl.filter(h=>h.userData.pulse);if(!hl.length)return null;const a=hl[0];const bb=new (a.geometry.boundingBox?Object:Object)();a.geometry.computeBoundingBox();const c=a.geometry.boundingBox;const x=(c.min.x+c.max.x)/2,y=(c.min.y+c.max.y)/2;const v=new s.cam.position.constructor(x,0.04,-y).project(s.cam);const r=s.r.domElement.getBoundingClientRect();return [(v.x+1)/2*r.width+r.left,(1-v.y)/2*r.height+r.top]})()""")
                nb=await pg.query_selector_all('#panel #opts .btn:not(.sm)')
                txt=await pg.inner_text('#panel h3')
                if info and 0<info[0]<W and 0<info[1]<H and not (await pg.query_selector('#panel #optsAll[style*="none"]') is None):
                    maps+=1
                    if maps==1: await pg.screenshot(path=f'/tmp/ui_{tag}_map.png')
                    await pg.mouse.click(info[0],info[1]);await pg.wait_for_timeout(700)
                    if not await pg.query_selector('#cbar') and not await pg.query_selector('#modal.on'):
                        # la ficha pudo no alcanzar; elige por botón
                        pass
                    continue
                if nb:
                    await nb[0].evaluate('e=>e.click()');await pg.wait_for_timeout(250);continue
                allb=await pg.query_selector_all('#panel .btn:not(.sm)')
                if allb: await allb[0].evaluate('e=>e.click()');await pg.wait_for_timeout(250)
            else: await pg.wait_for_timeout(300)
        await pg.screenshot(path=f'/tmp/ui_{tag}_end.png');print('steps',i)
        json.dump({'vp':[W,H],'medidos':len(VIS),'arrastre_ok':DRAG,'problemas':{k:v for k,v in VIS.items() if v},'errores_consola':errs[:10]},open(f'/tmp/vis_{tag}.json','w'),ensure_ascii=False,indent=1)
        print(tag,'ventanas medidas',len(VIS),'arrastre ok',len(DRAG),'problemas',sum(1 for v in VIS.values() if v),'maps',maps,'confirm',confirm,'errors',errs[:5])
        await b.close()
asyncio.run(main())
