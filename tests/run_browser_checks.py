# -*- coding: utf-8 -*-
"""youngkkl 브라우저 검증 (Playwright + 로컬 http.server)
- 390×844 / 1440×900 전 페이지 캡처 (work/youngkkl-shots/)
- 가로 넘침 0 · 콘솔 에러 0 확인
- JS 계산값 ↔ Python 기준값 경계값 대조
- 영수증 PNG 다운로드(1080×1920) 및 링크 복사 확인

실행: LD_LIBRARY_PATH=/workspace/.local/syslibs/usr/lib/x86_64-linux-gnu python3 work/youngkkl-app/tests/run_browser_checks.py
"""
import asyncio, functools, http.server, json, os, socketserver, sys, threading, time
from pathlib import Path

HERE = Path(__file__).resolve().parent
APP = (HERE / '..').resolve()
ROOT = (HERE / '..' / '..' / '..').resolve()
SHOTS = (ROOT / 'work' / 'youngkkl-shots')
sys.path.insert(0, str(HERE))
import calc_ref as C

from playwright.async_api import async_playwright

SHOTS.mkdir(parents=True, exist_ok=True)
RESULTS = {'pages': {}, 'js_vs_py': [], 'downloads': {}, 'console_errors': [], 'page_errors': [], 'overflows': []}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_server():
    handler = functools.partial(QuietHandler, directory=str(APP))
    httpd = socketserver.TCPServer(('127.0.0.1', 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


async def check_page(browser, base, name, path):
    per = {}
    for vw, vh, tag in [(390, 844, '390'), (1440, 900, '1440')]:
        ctx = await browser.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=1)
        page = await ctx.new_page()
        errs = []
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        await page.goto(base + path, wait_until='networkidle')
        await page.wait_for_timeout(400)
        over = await page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        height = await page.evaluate('document.documentElement.scrollHeight')
        shot = SHOTS / f'{name}-{tag}.png'
        await page.screenshot(path=str(shot), full_page=True)
        per[tag] = {'overflow_px': over, 'scroll_height': height, 'shot': str(shot), 'errors': errs}
        if over > 1:
            RESULTS['overflows'].append(f'{name}-{tag}: {over}px')
        RESULTS['console_errors'].extend([f'{name}-{tag}: {e}' for e in errs])
        await ctx.close()
    RESULTS['pages'][name] = per


async def js_vs_py(page, data):
    """브라우저 JS(YK.*) 계산값을 Python 기준 구현과 대조."""
    pairs = []
    # topPercent 경계값
    for g in [5_000_000, 10_000_000, 10_000_001, 15_000_000, 20_000_000, 25_000_000, 30_000_000, 40_000_000,
              45_000_000, 50_000_000, 60_000_000, 80_000_000, 100_000_000, 150_000_000, 200_000_000,
              300_000_000, 500_000_000, 1_000_000_000, 2_000_000_000]:
        js = await page.evaluate('(g) => { const r = YK.topPercent(g); return {kind: r.kind, pct: r.pct, text: r.text}; }', g)
        py = C.top_percent(g)
        pairs.append((f'topPercent({g})', js, {'kind': py['kind'], 'pct': py['pct'], 'text': py['text']}))

    # calcAnnual / signing / clawback 대표값
    js = await page.evaluate('''() => {
      const a = YK.calcAnnual(50000000, {dependents: 1});
      const s = YK.signingCalc({salaryMan: 5000, bonusMan: 1000, dependents: 1});
      const s2 = YK.signingCalc({salaryMan: 5000, bonusMan: 3000, dependents: 1});
      const k = YK.clawbackCalc({amountMan: 1000, requiredMonths: 24, actualMonths: 12, basis: 'gross', method: 'prorata', salaryMan: 5000, dependents: 1});
      const k2 = YK.clawbackCalc({amountMan: 1000, requiredMonths: 24, actualMonths: 12, basis: 'net', method: 'prorata', salaryMan: 5000, dependents: 1});
      return {
        annual: {taxBase: a.taxBase, grossTax: a.grossTax, credit: a.workTaxCredit, incomeTax: a.incomeTax, localTax: a.localTax, netAnnual: a.netAnnual, netMonthly: a.netMonthly, socialTotal: a.social.employee.total, pension: a.social.employee.pension},
        sign: {net: s.net, incomeTax: s.delta.incomeTax, localTax: s.delta.localTax, social: s.delta.social, baseRate: s.baseMarginal.rate, newRate: s.newMarginal.rate},
        sign2: {baseRate: s2.baseMarginal.rate, newRate: s2.newMarginal.rate, split: s2.splitTwoYearTax},
        claw: {ratio: k.ratio, returnAmount: k.returnAmount, refundableTax: k.refundableTax},
        claw2: {ratio: k2.ratio, returnAmount: k2.returnAmount}
      };
    }''')
    pa = C.calc_annual(50_000_000, 1)
    ps = C.signing_calc(5000, 1000, 1)
    ps2 = C.signing_calc(5000, 3000, 1)
    pk = C.clawback_calc(1000, 24, 12, 'gross', 'prorata', 5000, 1)
    pk2 = C.clawback_calc(1000, 24, 12, 'net', 'prorata', 5000, 1)

    js_rc = await page.evaluate('''() => {
      const r = YK.receiptCalc({baseMan:5000, bonusMan:300, signingMan:0, nonTaxableMan:240, welfareMan:100, dependents:1, includeEmployer:true, region:'서울', job:'it', clsf:'2단계'});
      const r2 = YK.receiptCalc({baseMan:5000, bonusMan:300, signingMan:0, nonTaxableMan:240, welfareMan:100, dependents:1, includeEmployer:false, region:'서울', job:'it', clsf:'2단계'});
      return {grossMan:r.grossMan, totalCompMan:r.totalCompMan, topText:r.top.text, topPct:r.top.pct,
        regionDeltaPct:r.regionDeltaPct, nationalDeltaPct:r.nationalDeltaPct, medianDeltaPct:r.medianDeltaPct,
        severance:r.severance, employerSocial:r.employerSocial, netMonthly:r.annual.netMonthly, netAnnual:r.annual.netAnnual,
        wwMedian:r.wagework.median, totalCompNoEmployer:r2.totalCompMan};
    }''')
    py_rc = C.receipt_calc()
    py_rc2 = C.receipt_calc(include_employer=False)
    for k2, jv2, pv2 in [
        ('receipt.grossMan', js_rc['grossMan'], py_rc['grossMan']),
        ('receipt.totalCompMan', js_rc['totalCompMan'], py_rc['totalCompMan']),
        ('receipt.topText', js_rc['topText'], py_rc['top']['text']),
        ('receipt.topPct', js_rc['topPct'], py_rc['top']['pct']),
        ('receipt.regionDeltaPct', js_rc['regionDeltaPct'], py_rc['regionDeltaPct']),
        ('receipt.nationalDeltaPct', js_rc['nationalDeltaPct'], py_rc['nationalDeltaPct']),
        ('receipt.medianDeltaPct', js_rc['medianDeltaPct'], py_rc['medianDeltaPct']),
        ('receipt.severance', js_rc['severance'], py_rc['severance']),
        ('receipt.employerSocial', js_rc['employerSocial'], py_rc['employerSocial']),
        ('receipt.netMonthly', js_rc['netMonthly'], py_rc['annual']['netMonthly']),
        ('receipt.netAnnual', js_rc['netAnnual'], py_rc['annual']['netAnnual']),
        ('receipt.wwMedian', js_rc['wwMedian'], py_rc['wagework']['median']),
        ('receipt.totalCompNoEmployer', js_rc['totalCompNoEmployer'], py_rc2['totalCompMan']),
    ]:
        pairs.append((k2, jv2, pv2))

    for key, jv, pv in [
        ('calcAnnual.taxBase', js['annual']['taxBase'], pa['taxBase']),
        ('calcAnnual.grossTax', js['annual']['grossTax'], pa['grossTax']),
        ('calcAnnual.workTaxCredit', js['annual']['credit'], pa['workTaxCredit']),
        ('calcAnnual.incomeTax', js['annual']['incomeTax'], pa['incomeTax']),
        ('calcAnnual.localTax', js['annual']['localTax'], pa['localTax']),
        ('calcAnnual.netAnnual', js['annual']['netAnnual'], pa['netAnnual']),
        ('calcAnnual.netMonthly', js['annual']['netMonthly'], pa['netMonthly']),
        ('calcAnnual.socialTotal', js['annual']['socialTotal'], pa['social']['employee']['total']),
        ('calcAnnual.pension', js['annual']['pension'], pa['social']['employee']['pension']),
        ('signing.net', js['sign']['net'], ps['net']),
        ('signing.incomeTax', js['sign']['incomeTax'], ps['delta']['incomeTax']),
        ('signing.localTax', js['sign']['localTax'], ps['delta']['localTax']),
        ('signing.social', js['sign']['social'], ps['delta']['social']),
        ('signing.baseRate', js['sign']['baseRate'], ps['baseMarginal']['rate']),
        ('signing.newRate', js['sign']['newRate'], ps['newMarginal']['rate']),
        ('signing2.baseRate', js['sign2']['baseRate'], ps2['baseMarginal']['rate']),
        ('signing2.newRate', js['sign2']['newRate'], ps2['newMarginal']['rate']),
        ('signing2.split', js['sign2']['split'], ps2['splitTwoYearTax']),
        ('clawback.ratio', js['claw']['ratio'], pk['ratio']),
        ('clawback.returnAmount', js['claw']['returnAmount'], pk['returnAmount']),
        ('clawback.refundableTax', js['claw']['refundableTax'], pk['refundableTax']),
        ('clawbackNet.ratio', js['claw2']['ratio'], pk2['ratio']),
        ('clawbackNet.returnAmount', js['claw2']['returnAmount'], pk2['returnAmount']),
    ]:
        pairs.append((key, jv, pv))

    ok = 0
    for name, jv, pv in pairs:
        if isinstance(pv, dict):
            match = (jv.get('kind') == pv.get('kind') and jv.get('text') == pv.get('text') and
                     ((jv.get('pct') is None and pv.get('pct') is None) or
                      (jv.get('pct') is not None and pv.get('pct') is not None and abs(float(jv['pct']) - float(pv['pct'])) <= 1e-6)))
        elif isinstance(pv, str) or pv is None or isinstance(pv, bool):
            match = (jv == pv)
        else:
            match = abs(float(jv) - float(pv)) <= max(1e-6, abs(float(pv)) * 1e-9)
        RESULTS['js_vs_py'].append({'name': name, 'js': jv, 'py': pv, 'ok': match})
        if match:
            ok += 1
    return ok, len(pairs)


async def main():
    httpd, port = start_server()
    base = f'http://127.0.0.1:{port}'
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        await check_page(browser, base, 'main', '/')
        await check_page(browser, base, 'signing-bonus', '/signing-bonus/')
        await check_page(browser, base, 'clawback', '/signing-bonus-clawback/')

        # ---------- main: 상호작용 + JS/파이썬 대조 + PNG 다운로드 ----------
        ctx = await browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        await ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=base)
        page = await ctx.new_page()
        errs = []
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        await page.goto(base + '/', wait_until='networkidle')
        await page.wait_for_timeout(300)

        ok, total = await js_vs_py(page, C.DATA)

        # 기본 예시 렌더 확인
        defaults = {
            'bigGross': await page.inner_text('#bigGross'),
            'topPill': await page.inner_text('#topPill'),
            'grossSub': await page.inner_text('#grossSub'),
            'regionSub': await page.inner_text('#regionSub'),
            'bigComp': await page.inner_text('#bigComp'),
            'bigNetMonth': await page.inner_text('#bigNetMonth'),
            'bigNetYear': await page.inner_text('#bigNetYear'),
            'wwTitle': await page.inner_text('#wwTitle'),
            'wwAvg': await page.inner_text('#wwAvg'),
        }
        RESULTS['main_defaults'] = defaults

        # 값 변경 → 즉시 재계산
        await page.fill('#inSigning', '1000')
        await page.wait_for_timeout(150)
        changed = {
            'bigGross': await page.inner_text('#bigGross'),
            'topPill': await page.inner_text('#topPill'),
        }
        RESULTS['main_changed'] = changed

        # 직군·직급 없는 조합(영업판매직 4단계) → 폴백 메시지
        await page.select_option('#inJob', 'sales')
        await page.select_option('#inClsf', '4단계')
        await page.wait_for_timeout(200)
        RESULTS['main_fallback'] = {
            'wwBodyHidden': await page.evaluate("document.getElementById('wwBody').hidden"),
            'wwEmptyText': (await page.inner_text('#wwEmpty')).strip()[:120],
        }
        # 원복
        await page.select_option('#inJob', 'it')
        await page.select_option('#inClsf', '2단계')
        await page.fill('#inSigning', '0')
        await page.wait_for_timeout(200)

        # 영수증 PNG 다운로드
        async with page.expect_download(timeout=15000) as dl:
            await page.click('#btnSave')
        d = await dl.value
        f1 = SHOTS / 'receipt-1080x1920.png'
        await d.save_as(str(f1))
        RESULTS['downloads']['receipt'] = {'path': str(f1), 'suggested': d.suggested_filename, 'bytes': os.path.getsize(f1)}

        # 링크 복사 → 토스트
        await page.click('#btnCopy')
        await page.wait_for_timeout(300)
        RESULTS['copy_toast'] = await page.inner_text('#toast')
        RESULTS['console_errors'].extend([f'main-interact: {e}' for e in errs])
        await ctx.close()

        # ---------- signing: PNG ----------
        ctx = await browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        page = await ctx.new_page()
        errs = []
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        await page.goto(base + '/signing-bonus/', wait_until='networkidle')
        await page.wait_for_timeout(300)
        RESULTS['signing_defaults'] = {
            'baseRate': await page.inner_text('#sbBaseRate'),
            'newRate': await page.inner_text('#sbNewRate'),
            'bigNet': await page.inner_text('#sbBigNet'),
            'deductRate': await page.inner_text('#sbDeductRate'),
        }
        # 5,000만 + 3,000만 → 한계세율 15% → 24% 확인
        await page.fill('#sbBonus', '3000')
        await page.wait_for_timeout(150)
        RESULTS['signing_bracket_jump'] = {
            'baseRate': await page.inner_text('#sbBaseRate'),
            'newRate': await page.inner_text('#sbNewRate'),
            'bigNet': await page.inner_text('#sbBigNet'),
        }
        await page.fill('#sbBonus', '1000')
        await page.wait_for_timeout(200)
        async with page.expect_download(timeout=15000) as dl:
            await page.click('#sbSave')
        d = await dl.value
        f2 = SHOTS / 'signing-bonus-1080x1920.png'
        await d.save_as(str(f2))
        RESULTS['downloads']['signing'] = {'path': str(f2), 'suggested': d.suggested_filename, 'bytes': os.path.getsize(f2)}
        RESULTS['console_errors'].extend([f'signing-interact: {e}' for e in errs])
        await ctx.close()

        # ---------- clawback: PNG ----------
        ctx = await browser.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
        page = await ctx.new_page()
        errs = []
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errs.append('PAGEERROR ' + str(e)))
        await page.goto(base + '/signing-bonus-clawback/', wait_until='networkidle')
        await page.wait_for_timeout(300)
        RESULTS['claw_defaults'] = {
            'big': await page.inner_text('#cbBig'),
            'ratio': await page.inner_text('#cbRatio'),
            'left': await page.inner_text('#cbLeft'),
            'refund': await page.inner_text('#cbRefund'),
        }
        await page.check('input[name="cbBasis"][value="net"]')
        await page.wait_for_timeout(200)
        RESULTS['claw_net_basis'] = {
            'big': await page.inner_text('#cbBig'),
            'summary': await page.inner_text('#cbSummary'),
        }
        await page.check('input[name="cbBasis"][value="gross"]')
        await page.wait_for_timeout(200)
        async with page.expect_download(timeout=15000) as dl:
            await page.click('#cbSave')
        d = await dl.value
        f3 = SHOTS / 'clawback-1080x1920.png'
        await d.save_as(str(f3))
        RESULTS['downloads']['clawback'] = {'path': str(f3), 'suggested': d.suggested_filename, 'bytes': os.path.getsize(f3)}
        RESULTS['console_errors'].extend([f'clawback-interact: {e}' for e in errs])
        await ctx.close()

        await browser.close()
    httpd.shutdown()

    RESULTS['js_vs_py_summary'] = {'ok': ok, 'total': total}
    # PNG 크기 확인
    try:
        import fitz
        for k, v in RESULTS['downloads'].items():
            pix = fitz.Pixmap(v['path'])
            v['size'] = [pix.width, pix.height]
            pix = None
    except Exception as e:
        RESULTS['png_check_error'] = str(e)
    out = ROOT / 'work' / 'youngkkl-shots' / 'verification_summary.json'
    out.write_text(json.dumps(RESULTS, ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps(RESULTS, ensure_ascii=False, indent=1))


if __name__ == '__main__':
    asyncio.run(main())
