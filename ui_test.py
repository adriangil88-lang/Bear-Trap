import asyncio,sys
from playwright.async_api import async_playwright
W,H,tag=int(sys.argv[1]),int(sys.argv[2]),sys.argv[3]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
        pg=await b.new_page(viewport={'width':W,'height':H})
        errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)[:300]));pg.on('console',lambda m:errs.append(m.text[:200]) if m.type=='error' else None)
        await pg.goto('file:///home/claude/bt/dist/BearTrap_standalone.html');await pg.wait_for_timeout(2500)
        await pg.evaluate("document.querySelector('#nw')?.click()");await pg.wait_for_timeout(1200);await pg.evaluate("document.querySelector('#go')?.click()");await pg.wait_for_timeout(1500)
        shots=0;maps=0;confirm=0;stk=False;seen=set()
        import time;T0=time.time()
        for i in range(700):
            if time.time()-T0>int(sys.argv[4]) if len(sys.argv)>4 else False:break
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
        print(tag,'maps',maps,'confirm',confirm,'errors',errs[:5])
        await b.close()
asyncio.run(main())
