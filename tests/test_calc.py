# -*- coding: utf-8 -*-
"""youngkkl 계산 단위 테스트.
실행: python3 work/youngkkl-app/tests/test_calc.py -v
"""
import os, sys, unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import calc_ref as C

D = C.DATA


class TestNationalAnchors(unittest.TestCase):
    """국세청 4-2-4 공식 경계 앵커 정합성."""

    def test_official_anchor_values_present_in_data(self):
        anchor = {a['gt']: a['topPct'] for a in C.official_anchors()}
        self.assertAlmostEqual(anchor[100_000_000], 7.3535, places=4)   # 1억 초과 → 상위 7.35%
        self.assertAlmostEqual(anchor[50_000_000], 30.1156, places=4)    # 5천만 초과 → 30.12%
        self.assertAlmostEqual(anchor[30_000_000], 56.7095, places=4)    # 3천만 초과 → 56.71%
        self.assertAlmostEqual(anchor[20_000_000], 74.7921, places=4)
        self.assertAlmostEqual(anchor[15_000_000], 80.6833, places=4)
        self.assertAlmostEqual(anchor[10_000_000], 86.6393, places=4)
        self.assertAlmostEqual(anchor[200_000_000], 0.9449, places=4)
        self.assertAlmostEqual(anchor[300_000_000], 0.3521, places=4)
        self.assertAlmostEqual(anchor[500_000_000], 0.1079, places=4)
        self.assertAlmostEqual(anchor[1_000_000_000], 0.0250, places=4)
        self.assertEqual(len(anchor), 14)

    def test_top_percent_exact_at_official_boundaries(self):
        self.assertAlmostEqual(C.top_percent(100_000_000)['pct'], 7.3535, places=4)
        self.assertAlmostEqual(C.top_percent(50_000_000)['pct'], 30.1156, places=4)
        self.assertAlmostEqual(C.top_percent(30_000_000)['pct'], 56.7095, places=4)
        self.assertAlmostEqual(C.top_percent(20_000_000)['pct'], 74.7921, places=4)
        self.assertAlmostEqual(C.top_percent(15_000_000)['pct'], 80.6833, places=4)
        self.assertAlmostEqual(C.top_percent(200_000_000)['pct'], 0.9449, places=4)
        self.assertAlmostEqual(C.top_percent(500_000_000)['pct'], 0.1079, places=4)

    def test_display_text_matches_official_rounding(self):
        self.assertEqual(C.top_percent(100_000_000)['text'], '상위 약 7.4%')   # 7.35 → 약 7.4%
        self.assertEqual(C.top_percent(50_000_000)['text'], '상위 약 30.1%')   # 30.12 → 약 30.1%
        self.assertEqual(C.top_percent(30_000_000)['text'], '상위 약 56.7%')   # 56.71 → 약 56.7%

    def test_below_and_above_edges(self):
        self.assertEqual(C.top_percent(9_000_000)['kind'], 'below')
        self.assertEqual(C.top_percent(10_000_000)['kind'], 'below')
        r = C.top_percent(1_000_000_000)
        self.assertEqual(r['kind'], 'top')
        self.assertIn('0.025%', r['text'])
        self.assertEqual(C.top_percent(2_000_000_000)['kind'], 'top')

    def test_monotonic_non_increasing(self):
        prev = 100.0
        g = 11_000_000
        while g <= 1_000_000_000:
            p = C.top_percent(g)['pct']
            self.assertIsNotNone(p)
            self.assertLessEqual(p, prev + 1e-9, msg='non-monotonic at %s: %s > %s' % (g, p, prev))
            prev = p
            g = int(g * 1.12)
        # 경계 부근 촘촘히
        prev = 100.0
        for g in list(range(19_900_000, 20_100_000, 250_000)) + list(range(49_900_000, 50_100_000, 250_000)) + list(range(99_900_000, 100_100_000, 250_000)):
            p = C.top_percent(g)['pct']
            self.assertLessEqual(p, prev + 1e-9)
            prev = p

    def test_interpolated_values_reasonable(self):
        # 1.5억: 천분위 곡선 기준 약 2.39%
        self.assertAlmostEqual(C.top_percent(150_000_000)['pct'], 2.39, delta=0.05)
        # 2,500만: 66~67% 부근 (2,000~3,000 구간 보정)
        p = C.top_percent(25_000_000)['pct']
        self.assertTrue(60 < p < 70, p)
        # 평균 4,475만원은 상위 약 35% 지점
        p2 = C.top_percent(44_750_000)['pct']
        self.assertTrue(33 < p2 < 37, p2)
        # 중위 3,387만원은 상위 약 50%
        p3 = C.top_percent(33_874_801)['pct']
        self.assertAlmostEqual(p3, 50.0, delta=1.0)

    def test_data_sanity(self):
        self.assertEqual(len(D['national']['bands']), 109)
        self.assertEqual(D['national']['workers'], 21_078_535)
        self.assertEqual(len(D['national']['official']), 15)
        self.assertEqual(len(D['regions']), 17)
        self.assertEqual(len(D['jobs']['groups']), 12)
        self.assertEqual(len(D['industries']['rows']), 19)
        self.assertEqual(D['wagework']['availableCount'], 14)
        self.assertEqual(D['wagework']['totalCount'], 16)
        # 영업판매직 4단계 · 생산기능직 4단계는 미제공
        self.assertFalse(D['wagework']['combos']['영업판매직|4단계']['available'])
        self.assertFalse(D['wagework']['combos']['생산기능직|4단계']['available'])
        for k, v in D['wagework']['combos'].items():
            if v['available']:
                self.assertLessEqual(v['p25'], v['median'], k)
                self.assertLessEqual(v['median'], v['p75'], k)


class TestTax2026(unittest.TestCase):
    def test_earned_income_deduction_brackets(self):
        self.assertAlmostEqual(C.earned_income_deduction(5_000_000), 3_500_000)
        self.assertAlmostEqual(C.earned_income_deduction(10_000_000), 3_500_000 + 5_000_000 * 0.4)
        self.assertAlmostEqual(C.earned_income_deduction(30_000_000), 9_750_000)
        self.assertAlmostEqual(C.earned_income_deduction(50_000_000), 12_250_000)
        self.assertAlmostEqual(C.earned_income_deduction(100_000_000), 14_750_000)
        self.assertAlmostEqual(C.earned_income_deduction(200_000_000), 14_750_000 + 100_000_000 * 0.02)
        self.assertEqual(C.earned_income_deduction(2_000_000), 1_400_000)  # 총급여보다 크면 총급여
        self.assertLessEqual(C.earned_income_deduction(10_000_000_000), 20_000_000)

    def test_basic_rate_brackets(self):
        self.assertAlmostEqual(C.tax_from_base(10_000_000), 600_000)
        self.assertAlmostEqual(C.tax_from_base(14_000_000), 840_000)
        self.assertAlmostEqual(C.tax_from_base(20_000_000), 1_740_000)   # 84만 + 600만×15%
        self.assertAlmostEqual(C.tax_from_base(50_000_000), 6_240_000)   # 624만
        self.assertAlmostEqual(C.tax_from_base(88_000_000), 15_360_000)  # 624만+3,800만×24%
        self.assertAlmostEqual(C.tax_from_base(150_000_000), 37_060_000) # 1,536만+6,200만×35%
        self.assertAlmostEqual(C.tax_from_base(1_000_000_000), 384_060_000)
        self.assertAlmostEqual(C.tax_from_base(2_000_000_000), 2_000_000_000 * 0.45 - 65_940_000)

    def test_marginal_rate(self):
        self.assertEqual(C.marginal_rate(10_000_000)['rate'], 0.06)
        self.assertEqual(C.marginal_rate(14_000_000)['rate'], 0.06)
        self.assertEqual(C.marginal_rate(14_000_001)['rate'], 0.15)
        self.assertEqual(C.marginal_rate(40_000_000)['rate'], 0.15)
        self.assertEqual(C.marginal_rate(60_000_000)['rate'], 0.24)
        self.assertEqual(C.marginal_rate(90_000_000)['rate'], 0.35)
        self.assertEqual(C.marginal_rate(200_000_000)['rate'], 0.38)
        self.assertEqual(C.marginal_rate(400_000_000)['rate'], 0.40)
        self.assertEqual(C.marginal_rate(700_000_000)['rate'], 0.42)
        self.assertEqual(C.marginal_rate(1_500_000_000)['rate'], 0.45)

    def test_social_insurance_employee_rates(self):
        si = C.social_insurance(50_000_000)
        monthly = 50_000_000 / 12
        self.assertAlmostEqual(si['employee']['pension'], monthly * 0.0475 * 12, places=2)
        self.assertAlmostEqual(si['employee']['health'], monthly * 0.03595 * 12, places=2)
        self.assertAlmostEqual(si['employee']['ltc'], si['employee']['health'] * 0.1314, places=2)
        self.assertAlmostEqual(si['employee']['unemployment'], monthly * 0.009 * 12, places=2)
        # 사업주 부담: 근로자와 같은 연금·건강·장기요양·고용 + 고용안정 0.25% + 산재 0.7%
        self.assertAlmostEqual(si['employer']['pension'], si['employee']['pension'], places=2)
        self.assertAlmostEqual(si['employer']['stability'], monthly * 0.0025 * 12, places=2)
        self.assertAlmostEqual(si['employer']['industrial'], monthly * 0.007 * 12, places=2)
        self.assertGreater(si['employer']['total'], si['employee']['total'])

    def test_pension_cap_and_floor(self):
        hi = C.social_insurance(200_000_000)
        self.assertAlmostEqual(hi['pension_base'], 6_590_000)
        self.assertAlmostEqual(hi['employee']['pension'], 6_590_000 * 0.0475 * 12, places=2)
        lo = C.social_insurance(3_000_000)  # 월 25만원 < 하한 41만원
        self.assertAlmostEqual(lo['pension_base'], 410_000)
        self.assertAlmostEqual(lo['employee']['pension'], 410_000 * 0.0475 * 12, places=2)

    def test_work_tax_credit_limits(self):
        self.assertEqual(C.work_tax_credit(1_000_000, 30_000_000), 550_000)
        # 총급여 3,300만원 이하 한도 74만원
        self.assertEqual(C.work_tax_credit(2_000_000, 30_000_000), 740_000)
        # 3,300만 초과~7,000만: 74만 − (총급여−3,300만)×0.008, 단 최소 66만
        self.assertAlmostEqual(740000 - 17_000_000 * 0.008, 604_000)
        self.assertEqual(C.work_tax_credit(2_000_000, 50_000_000), 660_000)
        # 7,000만 초과~1.2억: 66만 − (총급여−7,000만)×0.5, 단 최소 50만
        self.assertEqual(C.work_tax_credit(2_000_000, 100_000_000), 500_000)
        # 1.2억 초과: 50만 − (총급여−1.2억)×0.5, 단 최소 20만
        self.assertEqual(C.work_tax_credit(2_000_000, 160_000_000), 200_000)
        self.assertEqual(C.work_tax_credit(2_000_000, 300_000_000), 200_000)

    def test_annual_calc_50m_hand_check(self):
        a = C.calc_annual(50_000_000, dependents=1)
        self.assertAlmostEqual(a['earnedDeduction'], 12_250_000)
        self.assertAlmostEqual(a['earnedIncome'], 37_750_000)
        si = a['social']['employee']
        self.assertAlmostEqual(si['pension'], 2_375_000, places=1)
        self.assertAlmostEqual(si['health'], 1_797_500, places=1)
        self.assertAlmostEqual(si['ltc'], 236_191.5, places=1)
        self.assertAlmostEqual(si['unemployment'], 450_000, places=1)
        self.assertAlmostEqual(si['total'], 4_858_691.5, places=1)
        self.assertAlmostEqual(a['taxBase'], 50_000_000 - 12_250_000 - 1_500_000 - si['total'], places=2)
        self.assertAlmostEqual(a['grossTax'], a['taxBase'] * 0.15 - 1_260_000, places=2)
        self.assertEqual(a['workTaxCredit'], 660_000)
        self.assertAlmostEqual(a['incomeTax'], a['grossTax'] - 660_000, places=2)
        self.assertAlmostEqual(a['localTax'], a['incomeTax'] * 0.1, places=2)
        self.assertAlmostEqual(a['netAnnual'], 50_000_000 - si['total'] - a['incomeTax'] - a['localTax'], places=2)
        self.assertAlmostEqual(a['netMonthly'], a['netAnnual'] / 12, places=2)

    def test_dependents_increase_net(self):
        a1 = C.calc_annual(60_000_000, dependents=1)
        a3 = C.calc_annual(60_000_000, dependents=3)
        self.assertAlmostEqual(a1['taxBase'] - a3['taxBase'], 3_000_000)
        self.assertLess(a3['incomeTax'], a1['incomeTax'])

    def test_zero_income(self):
        a = C.calc_annual(0)
        self.assertEqual(a['incomeTax'], 0)
        self.assertEqual(a['netAnnual'], 0)
        self.assertEqual(a['taxBase'], 0)


class TestReceipt(unittest.TestCase):
    def test_default_example_consistent(self):
        r = C.receipt_calc()
        self.assertEqual(r['grossMan'], 5300)
        self.assertEqual(r['gross'], 53_000_000)
        self.assertAlmostEqual(r['totalCompMan'], 5300 + 240 + 100 + 5300 / 12 + r['employerSocial'] / 10000, places=4)
        self.assertEqual(r['top']['kind'], 'pct')
        # 순위는 총급여(①) 기준으로만 계산됨: 같은 총급여면 비과세/복지가 달라도 순위 동일
        r2 = C.receipt_calc(non_taxable_man=0, welfare_man=0, include_employer=False)
        self.assertAlmostEqual(r['top']['pct'], r2['top']['pct'])
        self.assertLess(r2['totalComp'], r['totalComp'])

    def test_ranking_uses_gross_not_total_comp(self):
        # 비과세를 1,000만원 더 넣어도 총급여·순위는 그대로
        a = C.receipt_calc(non_taxable_man=240)
        b = C.receipt_calc(non_taxable_man=1240)
        self.assertEqual(a['grossMan'], b['grossMan'])
        self.assertAlmostEqual(a['top']['pct'], b['top']['pct'])
        self.assertGreater(b['totalComp'], a['totalComp'])

    def test_region_and_job_comparison(self):
        r = C.receipt_calc(region='서울', job='it')
        self.assertEqual(r['region']['name'], '서울')
        self.assertAlmostEqual(r['region']['avg'], 5241.3)
        self.assertAlmostEqual(r['regionDeltaPct'], (5300 / 5241.3 - 1) * 100, places=6)
        self.assertEqual(r['jobGroup']['rows'][0]['annualMan'], 7009)
        self.assertAlmostEqual(r['nationalDeltaPct'], (5300 / 4475 - 1) * 100, places=6)
        self.assertAlmostEqual(r['medianDeltaPct'], (5300 / 3387.4801 - 1) * 100, places=6)
        # 존재하지 않는 조합이면 wagework 없음(None) → 폴백
        r2 = C.receipt_calc(job='sales', clsf='4단계')
        self.assertFalse(r2['wagework']['available'])
        # 직급 미선택이면 wagework 없음
        r3 = C.receipt_calc(clsf='')
        self.assertIsNone(r3['wagework'])
        # 14개 조합은 모두 매핑 직군과 일치
        for g in D['jobs']['groups']:
            for clsf in ['1단계', '2단계', '3단계', '4단계']:
                ww = D['wagework']['combos'][g['wageworkGroup'] + '|' + clsf]
                self.assertEqual(ww['jbgp'], g['wageworkGroup'])
                self.assertEqual(ww['clsf'], clsf)


class TestSigningBonus(unittest.TestCase):
    def test_bonus_tax_delta_and_net(self):
        s = C.signing_calc(5000, 1000, 1)
        d_income = s['withBonus']['incomeTax'] - s['base']['incomeTax']
        d_local = s['withBonus']['localTax'] - s['base']['localTax']
        d_social = s['withBonus']['social']['employee']['total'] - s['base']['social']['employee']['total']
        self.assertAlmostEqual(s['delta']['incomeTax'], d_income, places=6)
        self.assertAlmostEqual(s['delta']['localTax'], d_local, places=6)
        self.assertAlmostEqual(s['delta']['social'], d_social, places=6)
        self.assertAlmostEqual(s['net'], 10_000_000 - d_income - d_local - d_social, places=6)
        self.assertAlmostEqual(s['effectiveDeductionRate'], (10_000_000 - s['net']) / 10_000_000, places=9)

    def test_marginal_rate_jumps(self):
        s = C.signing_calc(5000, 3000, 1)  # 5,000만 + 3,000만 = 8,000만
        self.assertEqual(s['baseMarginal']['rate'], 0.15)
        self.assertEqual(s['newMarginal']['rate'], 0.24)
        s2 = C.signing_calc(5000, 1000, 1)
        self.assertEqual(s2['baseMarginal']['rate'], 0.15)
        self.assertEqual(s2['newMarginal']['rate'], 0.15)

    def test_zero_bonus(self):
        s = C.signing_calc(5000, 0, 1)
        self.assertAlmostEqual(s['delta']['incomeTax'], 0)
        self.assertAlmostEqual(s['net'], 0)
        self.assertEqual(s['effectiveDeductionRate'], 0)

    def test_split_bonus_not_more_tax(self):
        # 2년 분산은 누진구간 완화로 총 세금이 같거나 적음 (같은 연봉 가정)
        for sal, bon in [(5000, 1000), (5000, 3000), (8000, 4000), (3000, 2000)]:
            s = C.signing_calc(sal, bon, 1)
            lump = s['delta']['incomeTax'] + s['delta']['localTax']
            self.assertLessEqual(s['splitTwoYearTax'], lump + 1e-6, msg='%s %s' % (sal, bon))


class TestClawback(unittest.TestCase):
    def test_prorata_gross(self):
        k = C.clawback_calc(1000, 24, 12, 'gross', 'prorata', 5000, 1)
        self.assertFalse(k['done'])
        self.assertAlmostEqual(k['ratio'], 0.5)
        self.assertAlmostEqual(k['returnAmount'], 5_000_000)
        self.assertAlmostEqual(k['monthsLeft'], 12)
        self.assertAlmostEqual(k['refundableTax'], k['taxPaid'] * 0.5, places=6)

    def test_full_return(self):
        k = C.clawback_calc(1000, 24, 12, 'gross', 'full', 5000, 1)
        self.assertAlmostEqual(k['ratio'], 1.0)
        self.assertAlmostEqual(k['returnAmount'], 10_000_000)
        self.assertAlmostEqual(k['refundableTax'], k['taxPaid'], places=6)

    def test_net_basis(self):
        k = C.clawback_calc(1000, 24, 12, 'net', 'prorata', 5000, 1)
        s = C.signing_calc(5000, 1000, 1)
        self.assertAlmostEqual(k['returnAmount'], s['net'] * 0.5, places=6)
        self.assertLess(k['returnAmount'], 5_000_000)

    def test_actual_ge_required_returns_zero(self):
        k = C.clawback_calc(1000, 24, 24, 'gross', 'prorata', 5000, 1)
        self.assertTrue(k['done'])
        self.assertEqual(k['ratio'], 0)
        self.assertEqual(k['returnAmount'], 0)
        self.assertEqual(k['refundableTax'], 0)

    def test_actual_exceeds_required_zero(self):
        k = C.clawback_calc(1000, 24, 30, 'gross', 'full', 5000, 1)
        self.assertTrue(k['done'])
        self.assertEqual(k['returnAmount'], 0)

    def test_boundary_months(self):
        k0 = C.clawback_calc(1000, 24, 0, 'gross', 'prorata', 5000, 1)
        self.assertAlmostEqual(k0['ratio'], 1.0)
        self.assertAlmostEqual(k0['returnAmount'], 10_000_000)
        k23 = C.clawback_calc(1000, 24, 23, 'gross', 'prorata', 5000, 1)
        self.assertAlmostEqual(k23['ratio'], 1 / 24, places=9)
        self.assertAlmostEqual(k23['returnAmount'], 10_000_000 / 24, places=4)

    def test_required_zero(self):
        k = C.clawback_calc(1000, 0, 0, 'gross', 'prorata', 5000, 1)
        self.assertEqual(k['returnAmount'], 0)


class TestIndustryTable(unittest.TestCase):
    def test_known_values(self):
        rows = {r['산업']: r for r in D['industries']['rows']}
        self.assertEqual(rows['전체']['정액급여_중위수_천원'], 2750)
        self.assertEqual(rows['제조업']['정액급여_중위수_천원'], 3000)
        self.assertEqual(rows['정보통신업']['정액급여_중위수_천원'], 4000)
        self.assertEqual(rows['금융 및 보험업']['정액급여_중위수_천원'], 4721)
        for name, r in rows.items():
            self.assertLessEqual(abs(r['정액급여_평균_천원'] + r['초과급여_천원'] - r['월급여액_천원']), 1, name)


if __name__ == '__main__':
    unittest.main(verbosity=2)
