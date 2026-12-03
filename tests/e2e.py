# Uçtan uca deneme: python3 tests/e2e.py  (yerel sunucuyu kendisi başlatır)
import subprocess, time, os, sys, json
from playwright.sync_api import sync_playwright, expect

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'tests', 'shots'); os.makedirs(OUT, exist_ok=True)
PORT = 8799
KEY = os.environ.get('OPC_ADMIN_KEY', '')
srv = subprocess.Popen(['node', 'tests/devserver.mjs', str(PORT), '--clock=2026-12-25T09:00:00Z'], cwd=ROOT, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
time.sleep(1.2)
BASE = f'http://localhost:{PORT}'
passed = 0
def ok(name):
    global passed; passed += 1; print('OK  ', name)

def sort_and_join(page, name):
    page.goto(BASE + '/sort.html')
    page.get_by_role('button', name='Start').click()
    for i in range(8):
        page.locator('.opt').first.click()
    expect(page.get_by_text('The hat has decided')).to_be_visible()
    page.fill('#name', name)
    page.get_by_role('button', name='Join Owl Post Club').click()
    expect(page.locator('.err')).to_contain_text('13 or older')
    page.check('#age')
    page.get_by_role('button', name='Join Owl Post Club').click()
    page.wait_for_url('**/room.html?r=hall**')
    expect(page.locator('#onlineN')).to_contain_text('here')

try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        errors = []
        A = b.new_context(viewport={'width': 1366, 'height': 860}).new_page()
        B = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True).new_page()
        for pg in (A, B): pg.on('pageerror', lambda e: errors.append(str(e)))

        A.goto(BASE + '/'); expect(A.locator('#roomList')).to_contain_text('Great Hall')
        expect(A.locator('#cdTitle')).to_contain_text('On air now')
        A.screenshot(path=f'{OUT}/1-home.png', full_page=True); ok('ana sayfa: odalar ve canlı yayın kartı')

        sort_and_join(A, 'moonlit_quill'); ok('A: Seçmen Şapka + kayıt')
        sort_and_join(B, 'badger_brew'); ok('B (telefon): Seçmen Şapka + kayıt')
        expect(A.locator('#onlineN')).to_contain_text('2 here'); ok('çevrimiçi sayısı')

        A.fill('#text', 'Hello from the Great Hall!'); A.keyboard.press('Enter')
        expect(B.locator('.msgs')).to_contain_text('Hello from the Great Hall!'); ok('mesaj karşıya gidiyor')

        time.sleep(1.3); A.click('#spBtn'); A.fill('#text', 'In book 7 something huge happens'); A.keyboard.press('Enter')
        expect(B.locator('.hid')).to_contain_text('Book spoiler hidden'); expect(B.locator('.msgs')).not_to_contain_text('something huge')
        ok('spoiler B tarafında gizli')
        B.locator('.hid').click(); expect(B.locator('.msgs')).to_contain_text('something huge'); ok('dokununca açılıyor')

        time.sleep(1.3); A.fill('#text', 'check https://pirate.example.com/hp now'); A.keyboard.press('Enter')
        expect(B.locator('.msgs')).to_contain_text('[link removed]'); ok('link siliniyor')

        # bölüm odası: B henüz izlemediyse gizli
        A.goto(BASE + '/room.html?r=ep1'); B.goto(BASE + '/room.html?r=ep1')
        expect(A.locator('#title')).to_contain_text('Premiere night')
        time.sleep(1.3); A.fill('#text', 'That ending of episode 2!'); A.keyboard.press('Enter')
        expect(B.locator('.hid')).to_contain_text('episodes 1–2'); ok('bölüm odası: izlemeyene gizli')
        B.select_option('#prog', '2'); expect(B.locator('.msgs')).to_contain_text('That ending'); ok('ilerleme seçince görünüyor')
        A.screenshot(path=f'{OUT}/2-room-desktop.png'); B.screenshot(path=f'{OUT}/3-room-phone.png')

        # kapalı oda
        A.goto(BASE + '/room.html?r=ep3'); expect(A.locator('.msgs')).to_contain_text('This room opens'); ok('açılmamış bölüm odası kilitli')
        # şikâyet
        B.goto(BASE + '/room.html?r=hall'); rep = B.locator('.m', has_text='Hello from the Great Hall').locator('.rep')
        rep.click(); rep.click(); expect(rep).to_have_text('reported, thank you'); ok('şikâyet gönderildi')
        A.goto(BASE + '/room.html?r=hall'); expect(A.locator('.msgs')).to_contain_text('Hello from the Great Hall')
        if KEY:
            ad = b.new_context().new_page(); ad.on('dialog', lambda d: d.accept())
            ad.goto(BASE + '/admin.html#' + KEY); expect(ad.locator('#stats')).to_contain_text('Toplam kullanıcı: 2')
            expect(ad.locator('#list')).to_contain_text('Hello from the Great Hall')
            ad.screenshot(path=f'{OUT}/4-admin.png')
            ad.get_by_role('button', name='Mesajı sil').click()
            expect(A.locator('.msgs')).not_to_contain_text('Hello from the Great Hall'); ok('admin: mesaj silindi, odada anında kayboldu')
            ad.goto(BASE + '/admin.html#wrong'); ad.reload(); expect(ad.locator('#stats')).to_contain_text('Anahtar yanlış'); ok('admin: yanlış anahtar reddedilir')
        # puanlar
        A.goto(BASE + '/'); expect(A.locator('#cupList')).to_contain_text('pts')
        expect(A.locator('#cta')).to_contain_text('Continue as moonlit_quill'); ok('ana sayfa: puan tablosu ve "devam et"')
        # owl key ile başka cihazda giriş
        tok = A.evaluate("localStorage.getItem('opc_token')")
        C = b.new_context().new_page(); C.goto(BASE + '/sort.html'); C.get_by_role('button', name='I already have an owl key').click()
        C.fill('#key', json.loads(tok)); C.get_by_role('button', name='Sign in').click(); C.wait_for_url('**/room.html**')
        expect(C.locator('#mine')).to_contain_text('moonlit_quill'); ok('owl key ile ikinci cihazda giriş')
        for page in ('rules', 'privacy'):
            A.goto(f'{BASE}/{page}.html'); expect(A.locator('h1')).to_be_visible()
        ok('kurallar ve gizlilik sayfaları')
        assert not errors, errors; ok('sayfalarda JS hatası yok')
        b.close()
finally:
    srv.terminate()
print(f'\n{passed} adım geçti')
