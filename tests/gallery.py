"""Exercise an offline cover gallery. Use only generated test trips and sample art."""
import argparse
import hashlib
import json
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright, expect
import serve

args = argparse.ArgumentParser()
args.add_argument('--engine', choices=['chromium', 'webkit'], default='webkit')
args.add_argument('--from-build', type=Path, help='Optional v1.0 dist to upgrade in place')
args.add_argument('--url', help='Check published build using a clean browser profile')
args.add_argument('--break-pack', action='store_true', help='Corrupt one pack to exercise WebP fallback')
options = args.parse_args()
assert not (options.url and (options.break_pack or options.from_build))
dist = serve.root
art = sorted(Path('public/covers').glob('*.webp'))
hashes = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in art}
errors = []
requests = []
out = Path('test-results')
out.mkdir(exist_ok=True)


class Preview(serve.Preview):
    def do_GET(self):
        requests.append(self.path)
        if options.break_pack and self.path.endswith('.bin') and sum(p.endswith('.bin') for p in requests) == 1:
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b'broken')
        else:
            super().do_GET()


def launch():
    if options.url:
        return options.url, None
    if options.from_build:
        serve.root = options.from_build.resolve()
        assert (serve.root / 'sw.js').is_file()
    server = serve.ThreadingHTTPServer(('127.0.0.1', 0), Preview)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_port}/waybook/', server


def btn(label, scope=None):
    (scope or page).get_by_role('button', name=label, exact=True).filter(visible=True).last.click()


def photo_src():
    return page.locator('.ticket .art').evaluate('el=>el.style.backgroundImage')


def save_picture(label):
    page.wait_for_timeout(230)
    page.screenshot(path=out / f'{options.engine}-atlas-{label}.png', animations='disabled', scale='css')


def ready():
    expect(page.locator('.saved-line')).to_contain_text('离线可用', timeout=90000)
    page.evaluate('''async () => {
      const sw=navigator.serviceWorker
      await sw.ready
      if(!sw.controller) await new Promise(resolve=>sw.addEventListener('controllerchange',resolve,{once:true}))
    }''')


def upgrade():
    global requests
    assert 'rail.webp' in photo_src()
    btn('新建')
    page.get_by_label('旅程名称').fill('旧版旅程')
    page.locator('input[type=file]').set_input_files('public/covers/paris.webp')
    expect(page.locator('.picked img')).to_be_visible()
    btn('创建')
    expect(page.locator('.art-title')).to_contain_text('旧版旅程')
    original = photo_src()
    assert 'data:image/jpeg' in original
    requests = []
    serve.root = dist
    btn('设置与数据')
    page.evaluate('async () => {const r=await navigator.serviceWorker.getRegistration();await r.update()}')
    expect(page.get_by_role('button', name='更新到新版本')).to_be_visible(timeout=35000)
    with page.expect_navigation(wait_until='domcontentloaded'):
        btn('更新到新版本')
    ready()
    expect(page.locator('.art-title')).to_contain_text('旧版旅程')
    assert photo_src() == original
    btn('编辑旅程')
    expect(page.locator('.cover-current')).to_contain_text('我的照片')
    btn('搜索封面')
    btn('北京')
    btn('关闭', page.locator('.atlas'))
    expect(page.locator('.cover-current')).to_contain_text('我的照片')
    btn('关闭')
    page.locator('.art-title').click()
    page.locator('.select-trip').filter(has_text='镰仓海岸漫游').click()
    expect(page.locator('.total')).to_have_text('¥1,768.40')
    assert 'rail.webp' in photo_src()
    print('PASS upgrade, original picture, demo and booked amounts', flush=True)


def validate_cache():
    cached = page.evaluate('''async () => {
      const keys=(await caches.keys()).filter(k=>k.startsWith("waybook:"))
      if(keys.length!==1) throw Error('expected one active cache, got '+keys)
      const cache=await caches.open(keys[0])
      const hashes={}
      for(const req of await cache.keys()){
        if(!req.url.includes('/covers/')) continue
        const res=await cache.match(req)
        if(res.headers.get("content-type").split(";")[0]!=="image/webp") throw Error("bad type "+req.url)
        const h=new Uint8Array(await crypto.subtle.digest("SHA-256",await res.arrayBuffer()))
        hashes[req.url.split("/").pop()]=Array.from(h,n=>n.toString(16).padStart(2,"0")).join("")
      }
      return hashes
    }''')
    assert cached == hashes, [k for k in hashes if hashes[k] != cached.get(k)]
    if not options.url:
        packs = [x for x in requests if x.endswith('.bin')]
        individual = [x for x in requests if x.endswith('.webp')]
        assert len(packs) == len(list((dist/'offline').glob('*.bin'))), packs
        assert (len(individual) > 1) == options.break_pack, individual
        print('requests', len(packs), 'packs,', len(individual), 'individual WebPs', flush=True)
    print('PASS SHA-256 of all', len(cached), 'offline images', flush=True)


def run():
    expect(page.locator('.total')).to_have_text('¥1,768.40')
    assert 'rail.webp' in photo_src()
    btn('新建')
    page.get_by_label('旅程名称').fill('去札幌与小樽看雪')
    current = page.locator('.cover-current')
    expect(current).to_contain_text('默认封面')
    btn('北海道', page.locator('.cover-hints'))
    expect(current).to_contain_text('北海道')
    btn('恢复默认')
    btn('搜索封面')
    gallery = page.locator('dialog.atlas')
    search = gallery.get_by_role('searchbox')
    picks = gallery.locator('.atlas-pick')
    expect(picks).to_have_count(len(hashes)-1)
    assert gallery.evaluate('d=>d.scrollWidth<=d.clientWidth+1 && d.scrollHeight<=d.clientHeight+1')
    save_picture('start')
    btn('收藏', gallery)
    expect(gallery).to_contain_text('还没有收藏')
    btn('欧洲', gallery)
    expect(picks).to_have_count(31)
    search.fill('火星基地')
    expect(gallery).to_contain_text('封面暂未更新')
    expect(picks).to_have_count(0)
    btn('清空搜索')
    search.fill('美国')
    expect(picks).to_have_count(10)
    search.fill('日本')
    expect(picks).to_have_count(8)
    btn('北海道', gallery)
    btn('收藏当前封面', gallery)
    expect(gallery.get_by_role('button', name='取消收藏北海道', exact=True)).to_be_visible()
    expect(gallery.locator('.atlas-location')).to_contain_text('富良野花田')
    save_picture('japan')
    search.fill('小樽')
    expect(picks).to_have_count(1)
    btn('使用', gallery)
    expect(current).to_contain_text('北海道')
    assert page.evaluate("document.body.style.overflow") == 'hidden'
    btn('搜索封面')
    btn('收藏', gallery)
    expect(picks).to_have_count(1)
    search.fill('New York')
    btn('纽约', gallery)
    page.keyboard.press('Escape')
    expect(gallery).to_have_count(0)
    expect(current).to_contain_text('北海道')
    btn('创建')
    expect(page.locator('.art-title')).to_contain_text('去札幌与小樽看雪')
    assert 'hokkaido.webp' in photo_src()
    assert page.evaluate("document.body.style.overflow") == ''
    page.reload(wait_until='domcontentloaded')
    expect(page.locator('.art-title')).to_contain_text('去札幌与小樽看雪')
    assert 'hokkaido.webp' in photo_src()
    btn('编辑旅程')
    btn('搜索封面')
    btn('收藏', gallery)
    expect(picks).to_have_count(1)
    btn('取消收藏北海道', gallery)
    expect(gallery).to_contain_text('还没有收藏')
    btn('去逛逛')
    btn('随机换一张')
    expect(gallery.locator('.atlas-location')).not_to_contain_text('北海道')
    btn('恢复默认', gallery)
    btn('使用', gallery)
    expect(current).to_contain_text('默认封面')
    btn('保存')
    expect(page.locator('dialog')).to_have_count(0)
    assert 'depart.webp' in photo_src()
    btn('编辑旅程')
    btn('搜索封面')
    search.fill('月球')
    with page.expect_file_chooser() as fc:
        btn('选照片', gallery)
    fc.value.set_files('public/covers/okinawa.webp')
    expect(current).to_contain_text('我的照片')
    btn('保存')
    expect(page.locator('dialog')).to_have_count(0)
    assert 'data:image/jpeg' in photo_src()
    btn('编辑旅程')
    btn('搜索封面')
    search.fill('纽约')
    btn('纽约', gallery)
    btn('使用', gallery)
    btn('保存')
    expect(page.locator('dialog')).to_have_count(0)
    assert 'newyork.webp' in photo_src()
    btn('设置与数据')
    expect(page.locator('.version')).to_contain_text(json.loads(Path('package.json').read_text())['version'])
    btn('关闭')
    assert not errors, errors
    print('PASS default, hints, search, regions, favorites, shuffle, cancel, apply, photo, restore, persist', flush=True)


with sync_playwright() as pw:
    kwargs = {'channel': 'msedge'} if options.engine == 'chromium' else {}
    browser = getattr(pw, options.engine).launch(headless=True, **kwargs)
    context = browser.new_context(viewport={'width': 393, 'height': 852}, device_scale_factor=2,
                                  is_mobile=True, has_touch=True, locale='zh-CN')
    page = context.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: print(m.text[:200]) if m.type == 'error' else None)
    page.set_default_timeout(9000)
    url, server = launch()
    try:
        response = page.goto(url, wait_until='domcontentloaded', timeout=75000)
        assert response.ok
        ready()
        if options.from_build:
            upgrade()
        validate_cache()
        if server:
            server.shutdown()
            server.server_close()
            server = None
        if options.engine == 'chromium':
            context.set_offline(True)
        page.reload(wait_until='domcontentloaded')
        page.evaluate('''async names=>{
          for (const name of names){
            const img = new Image()
            img.src='./covers/'+name
            await img.decode()
            if(img.naturalWidth < 720) throw Error(name)
          }
        }''', list(hashes))
        print('PASS image decoding after reload', flush=True)
        run()
    except Exception:
        print(page.locator('body').inner_text()[-200:], flush=True)
        save_picture('failure')
        raise
    finally:
        if server:
            server.shutdown()
            server.server_close()
        browser.close()
