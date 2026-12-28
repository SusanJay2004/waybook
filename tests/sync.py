"""Two isolated mobile browser profiles. The default run uses an in-memory vault.
--live exercises the published UI and service with a disposable synthetic book.
"""
import argparse
import re
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument('--engine', default='chromium', choices=['chromium', 'webkit'])
parser.add_argument('--live', action='store_true')
args = parser.parse_args()
site = 'https://susanjay2004.github.io/waybook/'
api = 'https://waybook-vault.netlify.app/api/v1/vault'
dist = (Path(__file__).parent.parent / 'dist').resolve()
records = {}
errors = []
writes = []
requests = []
events = []


def asset(route):
    path = urlparse(route.request.url).path.removeprefix('/waybook/')
    resolved = (dist / (path or 'index.html')).resolve()
    if not resolved.is_relative_to(dist) or not resolved.is_file():
        return route.abort()
    suffix = resolved.suffix
    media = {'.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp',
             '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json'}
    route.fulfill(path=resolved, content_type=media.get(suffix))


def vault(route):
    r = route.request
    token = r.headers.get('authorization', '')
    tag = r.headers.get('x-waybook-revision')
    headers = {'Access-Control-Allow-Origin': 'https://susanjay2004.github.io',
               'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Waybook-Revision',
               'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
               'Access-Control-Expose-Headers': 'X-Waybook-Revision'}
    def reply(status, body=b'', revision=None):
        if revision:
            headers['X-Waybook-Revision'] = revision
        route.fulfill(status=status, body=body, headers=headers)
    if r.method == 'OPTIONS':
        return reply(204)
    if not re.fullmatch(r'Bearer [a-zA-Z0-9_-]{43}', token):
        return reply(401)
    revision, data = records.get(token, ('new', None))
    if r.method == 'GET':
        if not data:
            return reply(404 if revision == 'new' else 410)
        return reply(204, revision=revision) if revision == tag else reply(200, data, revision)
    if revision != tag:
        return reply(409)
    new = 'rev' + str(len(events)+1)
    events.append(r.method)
    records[token] = (new, r.post_data_buffer if r.method == 'PUT' else None)
    return reply(204, revision=new)


def observe(req):
    if req.url == api:
        requests.append(req.method)
        if req.method == 'PUT':
            writes.append(req.post_data_buffer)


def device(browser):
    ctx = browser.new_context(viewport=dict(width=390, height=844), is_mobile=True, has_touch=True,
                              locale='zh-CN', service_workers='allow' if args.live else 'block')
    if not args.live:
        ctx.route(site + '**', asset)
    if not args.live:
        ctx.route(api, vault)
    page = ctx.new_page()
    page.set_default_timeout(20000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', observe)
    page.on('dialog', lambda d: d.accept())
    page.on('requestfailed', lambda r: print('request failed', r.method, r.failure) if r.url == api else None)
    page.goto(site, wait_until='domcontentloaded', timeout=60000)
    expect(page.locator('.total')).to_have_text('¥1,768.40')
    return page


def tap(page, label):
    page.get_by_role('button', name=label, exact=True).filter(visible=True).first.click()


def cloud(page):
    tap(page, '设置与数据')
    page.get_by_text('私人云同步', exact=True).click()
    expect(page.locator('.cloud-hero')).to_be_visible()
    assert page.locator('dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')


def completed(page):
    expect(page.locator('.cloud-progress')).to_have_count(0, timeout=40000)
    if page.locator('.field-error').count():
        raise RuntimeError(page.locator('.field-error').inner_text())
    expect(page.locator('.cloud-panel')).to_contain_text('已连接 · 上次同步', timeout=20000)


def refresh(page):
    cloud(page)
    tap(page, '立即同步')
    completed(page)
    tap(page, '关闭')


def record(page, title, cost):
    tap(page, '记一笔')
    for char in str(cost):
        tap(page, char)
    page.get_by_label('消费项目').fill(title)
    tap(page, '保存账目')
    expect(page.locator('dialog')).to_have_count(0)


def rename(page, old, new):
    page.get_by_text(old, exact=True).first.click()
    page.get_by_label('消费项目').fill(new)
    tap(page, '保存账目')
    expect(page.locator('dialog')).to_have_count(0)


with sync_playwright() as p:
    browser = getattr(p, args.engine).launch(headless=True, **({'channel':'msedge'} if args.engine == 'chromium' else {}))
    a, b = device(browser), device(browser)
    a.locator('.new-link').click()
    a.get_by_label('旅程名称').fill('云端演示 • 两台设备')
    tap(a, '家人同行')
    tap(a, '开始旅程')
    record(a, '海边的咖啡', 25)
    cloud(a)
    assert requests == [], 'unpaired devices must not contact the vault'
    print('PASS local-only default')
    tap(a, '创建加密账本')
    completed(a)
    tap(a, '查看同步码')
    code = a.locator('.cloud-code code').inner_text()
    assert re.fullmatch(r'wb1\.[A-Za-z0-9_-]{43}', code)
    a.wait_for_function('document.querySelector(".cloud-code canvas").height > 160')
    picture = a.locator('.cloud-code canvas').evaluate('el=>el.toDataURL()')
    tap(a, '隐藏同步码')
    tap(a, '关闭')
    cloud(b)
    tap(b, '已有同步码')
    entry = b.get_by_label('另一台设备的同步码')
    entry.fill('invalid')
    tap(b, '连接并合并')
    expect(b.locator('.field-error')).to_contain_text('格式')
    if args.engine == 'chromium' and not args.live:
        # Feed the actual pairing QR to a disposable video track, never the host camera.
        b.evaluate("""async src => {
            const img = new Image()
            img.src=src
            await img.decode()
            const frame=document.createElement("canvas")
            frame.width=frame.height=640
            const ctx=frame.getContext("2d")
            const draw=()=>{
              ctx.fillStyle="white"
              ctx.fillRect(0,0,640,640)
              ctx.drawImage(img,80,80,480,480)
            }
            draw()
            const stream=frame.captureStream(12)
            const timer=setInterval(()=>{if(stream.active)draw();else clearInterval(timer)},80)
            Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>stream})
        }""", picture)
        tap(b, '扫描同步码')
        tap(b, '打开相机')
        expect(entry).to_be_visible()
        assert entry.input_value() == code
        print('PASS camera pairing with a synthetic video stream')
    else:
        entry.fill(code)
    tap(b, '连接并合并')
    completed(b)
    tap(b, '关闭')
    expect(b.locator('.total')).to_have_text('¥25.00')
    print('PASS device pairing and first download')
    # Simulate two disconnected ledgers by making changes before the undo grace period ends.
    if args.engine == 'chromium':
        b.context.set_offline(True)
    record(b, '另一台的车票', 17)
    record(a, '本机的门票', 30)
    refresh(a)
    if args.engine == 'chromium':
        b.context.set_offline(False)
    expect(b.locator('.cloud-caption')).to_contain_text('上次同步', timeout=40000)
    expect(b.locator('.total')).to_have_text('¥72.00')
    a.reload(wait_until='domcontentloaded')
    expect(a.locator('.total')).to_have_text('¥72.00', timeout=35000)
    print('PASS automatic push, concurrent merge, reconnect, relaunch and automatic pull')
    rename(b, '海边的咖啡', '本机的咖啡')
    rename(a, '海边的咖啡', '云端的咖啡')
    refresh(a)
    cloud(b)
    tap(b, '立即同步')
    expect(b.locator('.cloud-review')).to_be_visible()
    b.get_by_role('button',name=re.compile('采用云端版本')).click()
    tap(b, '确认选择并同步')
    completed(b)
    tap(b, '关闭')
    expect(b.get_by_text('云端的咖啡',exact=True)).to_be_visible()
    print('PASS conflict review before overwrite')
    cloud(b)
    tap(b, '断开本机')
    tap(b, '确认断开')
    expect(b.get_by_text('创建加密账本',exact=True)).to_be_visible()
    tap(b, '关闭')
    expect(b.locator('.total')).to_have_text('¥72.00')
    cloud(a)
    tap(a, '删除云端账本')
    tap(a, '确认永久删除')
    expect(a.get_by_text('创建加密账本',exact=True)).to_be_visible()
    tap(a, '关闭')
    expect(a.locator('.total')).to_have_text('¥72.00')
    cloud(b)
    tap(b, '已有同步码')
    b.get_by_label('另一台设备的同步码').fill(code)
    tap(b, '连接并合并')
    expect(b.locator('.field-error')).to_contain_text('已删除')
    print('PASS disconnect, delete, local retention and revoked code')
    assert len(writes) >= 4
    for data in writes:
        assert data.startswith(b'WB\x01') and code.encode() not in data
        assert '咖啡'.encode() not in data and '两台设备'.encode() not in data
    assert not errors, errors
    print('PASS encrypted requests', len(writes), 'no browser errors')
    browser.close()
