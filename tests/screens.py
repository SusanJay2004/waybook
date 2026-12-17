"""Capture application layouts with real browser engines and fictional data."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright

def run(url,out,engine):
    path=Path(out)
    path.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as p:
        options={}
        if engine=='chromium':options['channel']='msedge'
        browser=getattr(p,engine).launch(headless=True,**options)
        ctx=browser.new_context(viewport={'width':393,'height':852},device_scale_factor=1,has_touch=True,is_mobile=True,locale='zh-CN')
        page=ctx.new_page()
        page.on('console',lambda m: print('console',m.type,m.text[:400]) if m.type in ['error','warning'] else None)
        page.on('pageerror',lambda m:print('ERROR',m))
        page.set_default_timeout(7000)
        def shoot(name,full=False):
            page.wait_for_timeout(700)
            page.screenshot(animations="disabled",path=path/f'{engine}-{name}.png',full_page=full)
            print(name,page.evaluate('({w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight})'))
        page.goto(url,wait_until='networkidle')
        shoot('home',True)
        print(page.locator('body').inner_text()[:220])
        def hit(name):page.get_by_role('button',name=name,exact=True).filter(visible=True).first.click()
        hit('记一笔')
        shoot('keypad')
        hit('关闭')
        hit('新建')
        shoot('new')
        hit('关闭')
        hit('行程')
        shoot('agenda',True)
        hit('统计')
        shoot('report',True)
        hit('旅程')
        shoot('trips')
        hit('账本')
        page.set_viewport_size({'width':320,'height':640})
        shoot('mini')
        page.set_viewport_size({'width':1440,'height':990})
        shoot('desktop',True)
        page.set_viewport_size({'width':1024,'height':910})
        shoot('tablet')
        browser.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--url',default='http://127.0.0.1:4185/waybook/')
    parser.add_argument('--out',default='test-results')
    parser.add_argument('--engine',default='webkit')
    args=parser.parse_args()
    run(args.url,args.out,args.engine)
