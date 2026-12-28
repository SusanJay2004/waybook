"""Test real service-worker handoffs across local releases, never a user's profile."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
import time

from playwright.sync_api import expect, sync_playwright
import serve

cli = argparse.ArgumentParser()
cli.add_argument('--engine', choices=['webkit', 'chromium'], default='webkit')
source = cli.add_mutually_exclusive_group()
source.add_argument('--legacy', type=Path, help='Optional copy of the original 1.1 dist')
source.add_argument('--from-build', type=Path, help='Test a real automatic update from 1.2 or later')
cli.add_argument('--natural', action='store_true', help='Exit 1.1 without pressing its update button')
options = cli.parse_args()
root = Path(__file__).resolve().parent.parent
out = root / 'test-results'
out.mkdir(exist_ok=True)
dist = serve.root
version = json.loads((root / 'package.json').read_text())['version']
errors, requests = [], []
broken = False


class Preview(serve.Preview):
    def do_GET(self):
        requests.append(self.path)
        if broken and self.path.endswith('/index.html'):
            # Simulate stale HTML from the previous release at a CDN edge.
            response = (dist / 'index.html').read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', 'text/html')
            self.send_header('Content-Length', str(len(response)))
            self.end_headers()
            self.wfile.write(response)
        else:
            super().do_GET()


def revision(path):
    return re.search(r'data-build="([a-f0-9]+)"', (path / 'index.html').read_text(encoding='utf-8'))[1]


def release(folder, tag):
    # Change the real app bundle and re-run the production packer in an isolated directory.
    target = folder / 'dist'
    shutil.copytree(dist, target, dirs_exist_ok=True)
    (folder / 'scripts').mkdir(exist_ok=True)
    shutil.copy2(root / 'scripts/worker.js', folder / 'scripts/worker.js')
    html = (dist / 'index.html').read_text(encoding='utf-8')
    main = next((target / 'assets').glob('index-*.js'))
    marker = 'document.documentElement.dataset.fixture="' + tag + '";\n'
    code = marker + main.read_text(encoding='utf-8')
    bundle = 'index-' + sha256(code.encode()).hexdigest()[:12] + '.js'
    (main.parent / bundle).write_text(code, encoding='utf-8', newline='\n')
    main.unlink()
    (target / 'index.html').write_text(html.replace(main.name, bundle), encoding='utf-8', newline='\n')
    subprocess.run(['node', str(root / 'scripts/cache.mjs')], cwd=folder, check=True)
    return target


def check_for(predicate, seconds=20):
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        if predicate():
            return
        page.wait_for_timeout(100)
    raise AssertionError('Timed out, latest server requests: ' + repr(requests[-8:]))


def new_page():
    tab = context.new_page()
    tab.on('pageerror', lambda error: errors.append(str(error)))
    tab.set_default_timeout(10000)
    tab.goto(url, wait_until='domcontentloaded')
    expect(tab.locator('.saved-line')).to_contain_text('离线可用', timeout=30000)
    return tab


def click(label, scope=None):
    (scope or page).get_by_role('button', name=label, exact=True).filter(visible=True).first.click()


def draft(cost, label):
    click('记一笔')
    for key in cost:
        click(key, page.locator('dialog'))
    page.get_by_label('消费项目').fill(label)


def state(tab):
    # Compare all records, historical versions, and preferences, including photo bytes.
    return tab.evaluate("""async () => {
        const result = r => new Promise((resolve, reject) => {
            r.onsuccess = () => resolve(r.result)
            r.onerror = () => reject(r.error)
        })
        const db = await result(indexedDB.open('waybook-local-v1'))
        const tx = db.transaction(['library', 'undo'])
        const library = result(tx.objectStore('library').getAll())
        const undo = result(tx.objectStore('undo').getAll())
        const records = await Promise.all([library, undo])
        db.close()
        const bytes = new TextEncoder().encode(JSON.stringify(records))
        const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))
        return {
          ledger: Array.from(hash), history: records[1].length,
          likes: localStorage.getItem('waybook:cover-likes'),
          theme: localStorage.getItem('waybook-appearance'),
          sentinel: await caches.has('unrelated-cache')
        }
    }""")


def assert_loaded(tab, path, label=None):
    expect(tab.locator('html')).to_have_attribute('data-build', revision(path), timeout=30000)
    if label:
        expect(tab.locator('html')).to_have_attribute('data-fixture', label)
    expect(tab.locator('.logo')).to_be_visible()
    expect(tab.locator('html')).to_have_attribute('data-theme', 'dark')
    assert not errors, errors


def seed():
    page.evaluate("async () => { await caches.open('unrelated-cache') }")
    click('新建')
    page.get_by_label('旅程名称').fill('升级保留测试')
    click('家人同行')
    click('搜索封面')
    click('收藏北京')
    click('关闭', page.locator('.atlas'))
    page.locator('input[type=file]').set_input_files(str(root / 'public/covers/paris.webp'))
    expect(page.locator('.cover-current')).to_contain_text('我的照片')
    click('创建')
    expect(page.locator('.art-title')).to_contain_text('升级保留测试')
    click('行程')
    click('添加行程')
    page.get_by_placeholder('可以只写一句话').fill('小镇散步')
    click('保存')
    expect(page.locator('dialog')).to_have_count(0)
    page.locator('.agenda .pack-link').click()
    click('＋ 常用物品')
    page.get_by_role('checkbox').first.click()
    expect(page.get_by_role('checkbox').first).to_have_attribute('aria-checked', 'true')
    click('关闭')
    click('账本')
    draft('125', '海鲜晚餐')
    click('保存账目')
    expect(page.locator('.total')).to_have_text('¥125.00')
    click('设置与数据')
    click('夜航')
    click('关闭')
    data = state(page)
    assert data['history'] >= 5 and data['sentinel']
    assert data['likes'] == '["beijing"]' and data['theme'] == 'dark'
    return data


def legacy():
    global page
    click('设置与数据')
    expect(page.locator('.version')).to_contain_text('1.1')
    serve.root = dist
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(page.get_by_role('button', name='更新到新版本')).to_be_visible(timeout=30000)
    if options.natural:
        page.close()
        page = new_page()
    else:
        click('更新到新版本')
    assert_loaded(page, dist)
    print('PASS 1.1 migration', 'all old pages closed' if options.natural else 'original button', flush=True)


def first_install(cold):
    global page, broken
    # No active registration exists yet. The user can save an expense even while
    # the first install is rejected. Reconnection should fix it without a reload.
    serve.root = cold
    broken = True
    probe = browser.new_context(viewport={'width': 393, 'height': 852}, locale='zh-CN')
    page = probe.new_page()
    page.goto(url, wait_until='domcontentloaded')
    expect(page.locator('.total')).to_have_text('¥1,768.40')
    draft('9', '初次安装时保存')
    click('保存账目')
    expect(page.locator('.total')).to_have_text('¥1,777.40')
    click('设置与数据')
    expect(page.locator('.update-status')).to_contain_text('更新未完成', timeout=15000)
    saved = state(page)
    broken = False
    page.evaluate("window.dispatchEvent(new Event('online'))")
    expect(page.locator('.status')).to_contain_text('离线资源已就绪', timeout=25000)
    assert state(page) == saved
    probe.close()
    print('PASS failed first install, save during outage and repair on reconnect', flush=True)


def run(folder):
    global page, broken
    cold = release(folder / 'cold', 'cold')
    first_install(cold)
    initial = options.legacy or options.from_build or dist
    serve.root = initial.resolve()
    page = new_page()
    before = seed()
    requests.clear()
    if options.legacy:
        legacy()
    if options.from_build:
        assert revision(initial) != revision(dist)
        serve.root = dist
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        assert_loaded(page, dist)
        assert state(page) == before
        print('PASS automatic migration from prior published build with unchanged IndexedDB',flush=True)
    assert_loaded(page, dist)
    assert state(page) == before
    expect(page.locator('.total')).to_have_text('¥125.00')
    assert 'data:image/jpeg' in page.locator('.ticket .art').evaluate('el=>el.style.backgroundImage')
    click('设置与数据')
    expect(page.locator('.update-status')).to_contain_text('已开启自动更新')
    expect(page.locator('.update-status')).to_contain_text(version)
    expect(page.get_by_text('更新到新版本')).to_have_count(0)
    page.wait_for_timeout(250)
    page.screenshot(path=out / f'{options.engine}-update.png', animations='disabled')
    click('关闭')
    page.close()

    # Cold launch, with a new release already available. No interaction.
    serve.root = cold
    page = new_page()
    assert_loaded(page, cold, 'cold')
    assert state(page) == before
    print('PASS automatic cold start and unchanged full ledger, history, photo, itinerary, likes and theme', flush=True)

    # Simulate foregrounding with an unsaved expense. Keep both draft and undo window.
    draft('48', '还没提交的车票')
    warm = release(folder / 'warm', 'warm')
    serve.root = warm
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    check_for(lambda: page.evaluate("async () => !!(await navigator.serviceWorker.getRegistration()).waiting"))
    page.wait_for_timeout(1800)
    assert_loaded(page, cold, 'cold')
    expect(page.get_by_label('消费项目')).to_have_value('还没提交的车票')
    expect(page.locator('.amount-display')).to_have_text('48')
    assert state(page) == before
    click('保存账目')
    expect(page.locator('.total')).to_have_text('¥173.00')
    page.wait_for_timeout(1600)
    expect(page.get_by_role('button', name='撤销')).to_be_visible()
    assert_loaded(page, cold, 'cold')
    after = state(page)
    assert after != before
    assert_loaded(page, warm, 'warm')
    assert state(page) == after
    expect(page.locator('.total')).to_have_text('¥173.00')
    print('PASS foreground, draft, commit, undo grace period and unattended activation', flush=True)

    # A failed installation must not evict the working release. Reconnect and retry.
    recovery = release(folder / 'recovery', 'recovery')
    click('统计')
    click('设置与数据')
    broken = True
    serve.root = recovery
    page.evaluate("window.dispatchEvent(new Event('online'))")
    expect(page.locator('.update-status')).to_contain_text('更新未完成', timeout=25000)
    assert_loaded(page, warm, 'warm')
    assert state(page) == after
    assert page.evaluate("async () => (await (await fetch('./index.html')).text()).includes(document.documentElement.dataset.build)")
    broken = False
    page.evaluate("window.dispatchEvent(new Event('online'))")
    expect(page.locator('.update-status')).to_contain_text('新版已就绪', timeout=30000)
    page.wait_for_timeout(1800)
    assert_loaded(page, warm, 'warm')
    click('关闭')
    assert_loaded(page, recovery, 'recovery')
    expect(page.locator('.report-stats')).to_contain_text('¥173.00')
    assert state(page) == after
    print('PASS bad release rejected, reconnect, settings protected, return to statistics', flush=True)

    # A second tab can finish activation, but cannot interrupt this tab's draft.
    click('账本')
    click('编辑旅程')
    page.get_by_label('旅程名称').fill('跨窗口编辑测试')
    newest = release(folder / 'tabs', 'tabs')
    serve.root = newest
    other = new_page()
    assert_loaded(other, newest, 'tabs')
    other.close()
    page.bring_to_front()
    page.wait_for_timeout(1400)
    assert_loaded(page, recovery, 'recovery')
    expect(page.get_by_label('旅程名称')).to_have_value('跨窗口编辑测试')
    click('保存')
    expect(page.locator('.art-title')).to_contain_text('跨窗口编辑测试')
    final = state(page)
    assert_loaded(page, newest, 'tabs')
    assert state(page) == final
    expect(page.locator('.total')).to_have_text('¥173.00')
    assert not [p for p in requests if p.endswith('.bin')], 'unchanged gallery was downloaded again'
    print('PASS another tab activates, draft survives and unchanged covers use zero pack requests', flush=True)

    # Reopening the same release must not cause repeated reloads.
    page.evaluate("window.__samePage = true")
    page.evaluate("window.dispatchEvent(new Event('pageshow'))")
    page.wait_for_timeout(2200)
    assert page.evaluate('window.__samePage') is True
    assert state(page) == final
    assert not errors, errors
    print('PASS identical release stays open without a reload loop', flush=True)


with tempfile.TemporaryDirectory(dir=out) as temp, sync_playwright() as pw:
    server = serve.ThreadingHTTPServer(('127.0.0.1', 0), Preview)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/waybook/'
    kwargs = {'channel': 'msedge'} if options.engine == 'chromium' else {}
    browser = getattr(pw, options.engine).launch(headless=True, **kwargs)
    context = browser.new_context(viewport={'width': 393, 'height': 852}, device_scale_factor=1,
                                  is_mobile=True, has_touch=True, locale='zh-CN')
    page = None
    try:
        run(Path(temp))
    except Exception:
        print('Last requests', requests[-12:], 'errors', errors, flush=True)
        if page and not page.is_closed():
            print(page.locator('body').inner_text()[-380:], flush=True)
            page.screenshot(path=out / f'{options.engine}-update-failure.png')
        raise
    finally:
        browser.close()
        server.shutdown()
        server.server_close()
