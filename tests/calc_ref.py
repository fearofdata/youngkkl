# -*- coding: utf-8 -*-
"""Python reference implementation of the youngkkl calculators (mirrors assets/calc.js).
Used by tests/test_calc.py and tests/run_browser_checks.py to verify boundary values.
"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.abspath(os.path.join(HERE, '..', 'assets', 'data.json'))

with open(DATA_PATH, encoding='utf-8') as f:
    DATA = json.load(f)

RATES_2026 = {
    'pension_employee': 0.0475, 'pension_employer': 0.0475,
    'pension_base_min': 410000, 'pension_base_max': 6590000,
    'health_employee': 0.03595, 'health_employer': 0.03595,
    'ltc_ratio': 0.1314,
    'unemployment_employee': 0.009, 'unemployment_employer': 0.009,
    'employer_stability': 0.0025, 'industrial_accident': 0.007,
    'local_income_tax_rate': 0.1,
}

TAX_BRACKETS = [
    (14000000, 0.06, 0),
    (50000000, 0.15, 1260000),
    (88000000, 0.24, 5760000),
    (150000000, 0.35, 15440000),
    (300000000, 0.38, 19940000),
    (500000000, 0.40, 25940000),
    (1000000000, 0.42, 35940000),
    (float('inf'), 0.45, 65940000),
]


def clamp(v, lo, hi):
    return min(max(v, lo), hi)


def earned_income_deduction(gross):
    if gross <= 5000000:
        d = gross * 0.70
    elif gross <= 15000000:
        d = 3500000 + (gross - 5000000) * 0.40
    elif gross <= 45000000:
        d = 7500000 + (gross - 15000000) * 0.15
    elif gross <= 100000000:
        d = 12000000 + (gross - 45000000) * 0.05
    else:
        d = 14750000 + (gross - 100000000) * 0.02
    return min(d, 20000000, gross)


def tax_from_base(base):
    if base <= 0:
        return 0
    for up_to, rate, deduct in TAX_BRACKETS:
        if base <= up_to:
            return max(0, base * rate - deduct)
    return 0


def marginal_rate(base):
    if base <= 0:
        return {'rate': 0.06, 'upTo': 14000000, 'over': 0}
    prev = 0
    for up_to, rate, _ in TAX_BRACKETS:
        if base <= up_to:
            return {'rate': rate, 'upTo': None if up_to == float('inf') else up_to, 'over': prev}
        prev = up_to
    return {'rate': 0.45, 'upTo': None, 'over': 1000000000}


def work_tax_credit(gross_tax, gross_income):
    credit = gross_tax * 0.55 if gross_tax <= 1300000 else 715000 + (gross_tax - 1300000) * 0.30
    if gross_income <= 33000000:
        limit = 740000
    elif gross_income <= 70000000:
        limit = max(660000, 740000 - (gross_income - 33000000) * 0.008)
    elif gross_income <= 120000000:
        limit = max(500000, 660000 - (gross_income - 70000000) * 0.5)
    else:
        limit = max(200000, 500000 - (gross_income - 120000000) * 0.5)
    return min(credit, limit, gross_tax)


def social_insurance(gross_annual, rates=None):
    r = rates or RATES_2026
    monthly = gross_annual / 12
    if not (gross_annual > 0):
        z = {'pension': 0, 'health': 0, 'ltc': 0, 'unemployment': 0, 'total': 0}
        ez = {'pension': 0, 'health': 0, 'ltc': 0, 'unemployment': 0, 'stability': 0, 'industrial': 0, 'total': 0}
        return {'monthly': 0, 'pension_base': 0, 'employee': z, 'employer': ez}
    pension_base = clamp(monthly, r['pension_base_min'], r['pension_base_max'])
    emp = {
        'pension': pension_base * r['pension_employee'] * 12,
        'health': monthly * r['health_employee'] * 12,
        'unemployment': monthly * r['unemployment_employee'] * 12,
    }
    emp['ltc'] = emp['health'] * r['ltc_ratio']
    emp['total'] = emp['pension'] + emp['health'] + emp['ltc'] + emp['unemployment']

    er = {
        'pension': pension_base * r['pension_employer'] * 12,
        'health': monthly * r['health_employer'] * 12,
        'unemployment': monthly * r['unemployment_employer'] * 12,
        'stability': monthly * r['employer_stability'] * 12,
        'industrial': monthly * r['industrial_accident'] * 12,
    }
    er['ltc'] = er['health'] * r['ltc_ratio']
    er['total'] = er['pension'] + er['health'] + er['ltc'] + er['unemployment'] + er['stability'] + er['industrial']
    return {'monthly': monthly, 'pension_base': pension_base, 'employee': emp, 'employer': er}


def calc_annual(gross_annual, dependents=1):
    dependents = max(1, int(dependents or 1))
    gross = max(0.0, float(gross_annual))
    si = social_insurance(gross)
    earned_ded = earned_income_deduction(gross)
    earned_income = gross - earned_ded
    personal = dependents * 1500000
    social_ded = si['employee']['total']
    tax_base = max(0.0, earned_income - personal - social_ded)
    gross_tax = tax_from_base(tax_base)
    credit = work_tax_credit(gross_tax, gross)
    income_tax = max(0.0, gross_tax - credit)
    local_tax = income_tax * RATES_2026['local_income_tax_rate']
    total_ded = si['employee']['total'] + income_tax + local_tax
    net_annual = gross - total_ded
    return {
        'gross': gross, 'dependents': dependents, 'social': si,
        'earnedDeduction': earned_ded, 'earnedIncome': earned_income,
        'personalDeduction': personal, 'socialDeduction': social_ded,
        'taxBase': tax_base, 'grossTax': gross_tax, 'workTaxCredit': credit,
        'incomeTax': income_tax, 'localTax': local_tax, 'totalDeduction': total_ded,
        'netAnnual': net_annual, 'netMonthly': net_annual / 12,
        'effectiveTaxRate': (income_tax + local_tax) / gross if gross > 0 else 0,
        'marginal': marginal_rate(tax_base),
    }


def official_anchors(data=None):
    data = data or DATA
    out = [{'gt': r['gt'], 'topPct': r['topPct']} for r in data['national']['official'] if r['gt'] > 0 and r['topPct'] < 100]
    out.sort(key=lambda a: a['gt'])
    return out


def band_top_pct(gross, data=None):
    data = data or DATA
    bands = data['national']['bands']
    if gross >= bands[0]['avg']:
        return bands[0]['mid'] * 0.5
    if gross <= bands[-1]['avg']:
        return 99.5
    for a, b in zip(bands, bands[1:]):
        if b['avg'] <= gross <= a['avg']:
            if a['avg'] == b['avg']:
                return a['mid']
            return a['mid'] + (b['mid'] - a['mid']) * (a['avg'] - gross) / (a['avg'] - b['avg'])
    return 100.0


def top_percent(gross, data=None):
    data = data or DATA
    anchors = official_anchors(data)
    first, last = anchors[0], anchors[-1]
    if gross <= first['gt']:
        return {'kind': 'below', 'pct': None, 'text': '상위 86.6% 초과 · 하위 13.4% 이내'}
    if gross >= last['gt']:
        return {'kind': 'top', 'pct': last['topPct'], 'text': '상위 0.025% 이내'}
    i = 0
    while i < len(anchors) - 1:
        if anchors[i]['gt'] <= gross <= anchors[i + 1]['gt']:
            break
        i += 1
    a, b = anchors[i], anchors[i + 1]
    if gross == a['gt']:
        p = a['topPct']
    elif gross == b['gt']:
        p = b['topPct']
    else:
        fa = band_top_pct(a['gt'], data)
        fb = band_top_pct(b['gt'], data)
        fx = band_top_pct(gross, data)
        if fb == fa:
            p = a['topPct']
        else:
            t = clamp((fx - fa) / (fb - fa), 0, 1)
            p = a['topPct'] + t * (b['topPct'] - a['topPct'])
    text = ('상위 약 %.1f%%' % p) if p >= 0.1 else '상위 0.1% 이내'
    return {'kind': 'pct', 'pct': p, 'text': text}


def receipt_calc(base_man=5000, bonus_man=300, signing_man=0, non_taxable_man=240, welfare_man=100,
                 dependents=1, include_employer=True, region='서울', job='it', clsf='2단계'):
    gross_man = base_man + bonus_man + signing_man
    gross = gross_man * 10000
    annual = calc_annual(gross, dependents)
    employer_social = annual['social']['employer']['total']
    severance = gross / 12
    employer_add = (severance + employer_social) if include_employer else 0
    total_comp = gross + non_taxable_man * 10000 + welfare_man * 10000 + employer_add
    reg = next((r for r in DATA['regions'] if r['name'] == region), DATA['regions'][0])
    group = next((g for g in DATA['jobs']['groups'] if g['key'] == job), DATA['jobs']['groups'][0])
    ww = DATA['wagework']['combos'].get(group['wageworkGroup'] + '|' + clsf) if clsf else None
    return {
        'grossMan': gross_man, 'gross': gross, 'annual': annual, 'top': top_percent(gross),
        'totalComp': total_comp, 'totalCompMan': total_comp / 10000,
        'severance': severance if include_employer else 0,
        'employerSocial': employer_social if include_employer else 0,
        'region': reg, 'jobGroup': group, 'wagework': ww,
        'regionDeltaPct': (gross_man / reg['avg'] - 1) * 100,
        'nationalDeltaPct': (gross_man / DATA['regionNational']['avg'] - 1) * 100,
        'medianDeltaPct': (gross_man / (DATA['national']['medianEstimate'] / 10000) - 1) * 100,
    }


def signing_calc(salary_man=5000, bonus_man=1000, dependents=1):
    base = calc_annual(salary_man * 10000, dependents)
    wb = calc_annual((salary_man + bonus_man) * 10000, dependents)
    delta = {k: wb[v] - base[v] for k, v in {
        'incomeTax': 'incomeTax', 'localTax': 'localTax'
    }.items()}
    delta['social'] = wb['social']['employee']['total'] - base['social']['employee']['total']
    bonus_won = bonus_man * 10000
    net = bonus_won - delta['incomeTax'] - delta['localTax'] - delta['social']
    half = calc_annual((salary_man + bonus_man / 2) * 10000, dependents)
    split = 2 * (half['incomeTax'] + half['localTax']) - 2 * (base['incomeTax'] + base['localTax'])
    return {
        'base': base, 'withBonus': wb, 'delta': delta, 'bonusWon': bonus_won, 'net': net,
        'effectiveDeductionRate': (bonus_won - net) / bonus_won if bonus_won > 0 else 0,
        'baseMarginal': base['marginal'], 'newMarginal': wb['marginal'], 'splitTwoYearTax': split,
    }


def clawback_calc(amount_man=1000, required_months=24, actual_months=12, basis='gross', method='prorata',
                  salary_man=5000, dependents=1):
    amount_won = amount_man * 10000
    done = required_months > 0 and actual_months >= required_months
    ratio = 0.0 if done else (1.0 if method == 'full' else clamp((required_months - actual_months) / required_months, 0, 1) if required_months > 0 else 0)
    sign = signing_calc(salary_man, amount_man, dependents)
    net_received = sign['net']
    base_amount = net_received if basis == 'net' else amount_won
    return_amount = base_amount * ratio
    tax_paid = sign['delta']['incomeTax'] + sign['delta']['localTax']
    return {
        'done': done, 'monthsLeft': max(0, required_months - actual_months), 'ratio': ratio,
        'amountWon': amount_won, 'netReceived': net_received, 'returnAmount': return_amount,
        'taxPaid': tax_paid, 'refundableTax': tax_paid * ratio, 'sign': sign,
    }
