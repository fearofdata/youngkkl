# -*- coding: utf-8 -*-
"""Build assets/data.json + assets/data.js for the youngkkl app from the raw public-statistics exports."""
import csv, json, os, re, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..'))
RAW = os.path.join(ROOT, 'work', 'youngkkl-raw')
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'assets'))

def read_csv(name):
    with open(os.path.join(RAW, name), encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f))

def num(s):
    if s is None: return None
    s = str(s).replace(',', '').strip()
    if s in ('', '-', '—'): return None
    return float(s)

# ---------- national percentile (NTS 2024) ----------
bands_csv = read_csv('youngkkl_nts_bands_2024.csv')
bands = []
for r in bands_csv:
    p0 = float(r['상위_하한_pct']); p1 = float(r['상위_상한_pct'])
    avg = int(float(r['구간평균총급여_원']))
    bands.append({'p0': p0, 'p1': p1, 'mid': round((p0 + p1) / 2, 4), 'n': int(r['구간인원']), 'avg': avg})

official_csv = read_csv('youngkkl_nts_official_brackets_2024.csv')
official = []
total_n = 0
for r in official_csv:
    lo = int(r['하한_초과_원']); hi = int(r['상한_이하_원']) if r['상한_이하_원'].strip() else None
    n = int(r['인원']); pct = float(r['하한초과시_상위_pct'])
    total_n += n
    official.append({'gt': lo, 'le': hi, 'n': n, 'sharePct': float(r['비중_pct']), 'topPct': pct, 'label': r['총급여_구간']})

cutoffs_csv = read_csv('youngkkl_nts_cutoffs_2024.csv')
cutoffs = [{'topPct': float(r['상위_pct']), 'cutoff': int(r['커트라인_추정_원']), 'cumN': int(r['해당인원_누적'])} for r in cutoffs_csv]

national = {
    'year': 2024,
    'populationLabel': '근로소득 연말정산 신고자 21,078,535명 (일용·프리랜서·사업소득자 제외)',
    'workers': 21078535,
    'totalGross': 943257700000000,
    'mean': 44749680,
    'medianEstimate': 33874801,
    'official': official,
    'bands': bands,
    'cutoffs': cutoffs,
}

# ---------- regions (NTS 4-2-11, address based) ----------
reg_csv = read_csv('youngkkl_regions_sido_2024.csv')
wp_csv = read_csv('youngkkl_regions_workplace_sido_2024_derived.csv')
wp = {r['시도']: {'avg': num(r['평균총급여_만원(파생)']), 'n': int(num(r['집계인원']))} for r in wp_csv}
regions = []
for r in reg_csv:
    if r['시도'] == '전국': continue
    regions.append({
        'name': r['시도'], 'rank': int(r['순위']),
        'workers': int(num(r['근로소득자수'])),
        'avg': num(r['평균총급여_만원']),
        'median': num(r['중위추정_만원']),
        'over100mPct': num(r['1억초과_비중_pct']),
        'over100mN': int(num(r['1억초과_인원'])),
        'workplaceAvg': wp.get(r['시도'], {}).get('avg'),
        'workplaceN': wp.get(r['시도'], {}).get('n'),
    })
region_national = {'avg': 4475.0, 'median': 3415.0, 'over100mPct': 7.33, 'workers': 21078535}

# ---------- jobs (MOEL 2025.6, occupation-based annualised monthly wage) ----------
jobs_csv = read_csv('youngkkl_jobs_moel_2025.csv')
job_rows = []
for r in jobs_csv:
    job_rows.append({
        'group': r['앱_직군'], 'code': r['직종코드'], 'name': r['공식_직종명'],
        'monthlyK': int(num(r['월임금총액_천원'])), 'annualMan': int(num(r['연환산_만원'])),
        'workers': int(num(r['근로자수'])) if r['근로자수'].strip() else None, 'level': r['분류'],
    })

# App job groups -> representative official code(s) + wagework 직군 mapping
GROUPS = [
    ('it', 'IT·개발', ['22'], '연구개발직', 'IT·개발'),
    ('pm', '기획·PM', ['273', '312'], '사무관리직', '기획·전략·PM'),
    ('marketing', '마케팅', ['273'], '사무관리직', '마케팅'),
    ('sales', '영업', ['510', '274'], '영업판매직', '영업'),
    ('fin', '재무·회계', ['313', '312', '320'], '사무관리직', '재무·회계'),
    ('hr', 'HR', ['271'], '사무관리직', 'HR/인사'),
    ('design', '디자인', ['285'], '사무관리직', '디자인'),
    ('mfg', '생산·제조', ['8', '854', '863', '7'], '생산기능직', '생산·제조'),
    ('finance', '금융', ['272', '320'], '사무관리직', '금융'),
    ('medical', '의료', ['241', '243', '245'], '연구개발직', '의료'),
    ('eng', '공학·R&D', ['23', '234', '235', '232', '233', '231'], '연구개발직', '공학·R&D'),
    ('law', '법률·교육·연구', ['261', '252', '251', '211', '21'], '사무관리직', '법률·교육·연구'),
]
by_code = {}
for j in job_rows:
    by_code.setdefault(j['code'], []).append(j)
job_groups = []
for key, name, codes, ww, moel_group in GROUPS:
    rows = []
    for c in codes:
        for j in by_code.get(c, []):
            rows.append({'code': j['code'], 'name': j['name'], 'annualMan': j['annualMan'], 'monthlyK': j['monthlyK'], 'workers': j['workers'], 'level': j['level']})
    job_groups.append({'key': key, 'name': name, 'wageworkGroup': ww, 'moelGroup': moel_group, 'rows': rows})

jobs = {'meta': {'source': '고용노동부 「고용형태별근로실태조사」 2025년판 (2025년 6월 급여 기준, 2026-04-30 게시)',
                 'definition': '월 임금총액 = 정액급여 + 초과급여 + 전년도 연간특별급여÷12, 연환산 = 월 임금총액 × 12 (상용근로자 5인 이상)',
                 'note': '연환산은 연봉과 같은 개념이 아니며, 국세청 총급여와 모집단·정의가 달라 직접 비교하지 않아요(직군 간 나래비·평균 대비 참고용).'},
        'groups': job_groups, 'rows': job_rows}

# ---------- wagework (MOEL wagework.go.kr, 2024 basis estimate) ----------
ww = json.load(open(os.path.join(RAW, 'wagework', 'wagework_parsed_2024.json'), encoding='utf-8'))
ww_combos = {}
for key, cb in ww['combos'].items():
    jbgp = cb['jbgp']; clsf = cb['clsf']
    k = f'{jbgp}|{clsf}'
    if not cb.get('available'):
        ww_combos[k] = {'jbgp': jbgp, 'clsf': clsf, 'available': False}
        continue
    o = cb['overall']
    size = {r['label']: r for r in cb['breakdowns'].get('사업체규모별', [])}
    def ten(v):  # 천원 -> 만원 (1 decimal)
        return round(v / 10, 1) if v is not None else None
    ww_combos[k] = {
        'jbgp': jbgp, 'clsf': clsf, 'available': True,
        'avg': ten(o['avg']), 'p25': ten(o['p25']), 'median': ten(o['median']), 'p75': ten(o['p75']),
        'rse': round(o['rse_pct'], 1) if o.get('rse_pct') is not None else None,
        'size': [
            {'label': r['label'], 'avg': ten(r['avg']), 'p25': ten(r['p25']), 'median': ten(r['median']), 'p75': ten(r['p75'])}
            for r in cb['breakdowns'].get('사업체규모별', [])
        ],
    }
wagework = {
    'meta': {
        'source': '고용노동부 임금직업포털 워크피디아 · 직급별 임금정보 (https://www.wagework.go.kr/pt/c/a/retrieveClsfWageSrch.do)',
        'basis': '2024년 기준 추정치 (고용형태별근로실태조사 최근 3개년 + 사업체노동력조사 연계·분석)',
        'definition': '연간 임금 = 정액급여(기본급+통상적수당+기타수당) + 특별급여(고정상여금·변동상여금·성과급 등), 초과급여 제외',
        'population': '상용근로자 100인 이상 사업체의 전일제(Full-Time) 상용근로자, 임원·보직자 제외',
        'note': '표본근로자 60명 이상인 경우에만 제공 · 추정치 · 상대표준오차 큼',
        'fetched': '2026-12-25 KST',
        'labels': {'jbgp': ['사무관리직', '연구개발직', '영업판매직', '생산기능직'],
                   'clsf': ['1단계', '2단계', '3단계', '4단계'],
                   'clsfHint': ['실무 지원자', '실무 담당자', '실무 전문가', '팀·부서 관리자']},
    },
    'combos': ww_combos,
    'availableCount': sum(1 for v in ww_combos.values() if v.get('available')),
    'totalCount': len(ww_combos),
}

# ---------- industries (report2025.pdf p.62~75, 정액급여 중위수) ----------
ind = json.load(open(os.path.join(RAW, 'report2025_industry_median_2025.json'), encoding='utf-8'))
industries = {'meta': {'source': '고용노동부 「고용형태별근로실태조사」 2025년판 보고서 p.62~75 (2025년 6월 급여 기준, 전체근로자, 단위 천원)',
                       'note': '정액급여(기본급+통상적수당+기타수당)의 월 중위수. 초과급여·특별급여 제외. 연환산은 월×12 참고값.'},
              'rows': ind}

data = {'meta': {'built': '2026-12-25 KST', 'sourceA': '국세청 국세통계연보 2025 · 근로소득 천분위 자료(2024년 귀속)',
                 'sourceB': '고용노동부 고용형태별근로실태조사 2025년판(2025년 6월 기준)',
                 'sourceC': '고용노동부 임금직업포털 직급별 임금정보(2024년 기준 추정치)'},
        'national': national, 'regions': regions, 'regionNational': region_national,
        'jobs': jobs, 'wagework': wagework, 'industries': industries}

os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, 'data.json'), 'w', encoding='utf-8') as f:
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
with open(os.path.join(OUT, 'data.js'), 'w', encoding='utf-8') as f:
    f.write('/* 자동 생성: tools/build_data.py — 국세청·고용노동부 공공 통계만 사용 */\n')
    f.write('window.YK_DATA = ')
    json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    f.write(';\n')

print('data.json bytes:', os.path.getsize(os.path.join(OUT, 'data.json')))
print('bands:', len(bands), 'official:', len(official), 'regions:', len(regions), 'jobGroups:', len(job_groups), 'jobRows:', len(job_rows))
print('wagework combos available:', wagework['availableCount'], '/', wagework['totalCount'], 'industries:', len(ind))
print('wagework keys:', sorted(ww_combos.keys())[:5], '...')
