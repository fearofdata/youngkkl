/* youngkkl — 계산 코어 (브라우저 전용, 전역 YK)
 * 모든 숫자는 공공 통계(YK_DATA)와 2026년 세법·요율(공식)으로만 계산합니다.
 * 참고용 추정치이며 정확한 세액은 국세청·노무사/세무사 확인이 필요합니다.
 */
(function (global) {
  'use strict';

  var RATES_2026 = {
    year: 2026,
    pensionEmployee: 0.0475,      // 국민연금 근로자 4.75% (총 9.5%)
    pensionEmployer: 0.0475,
    pensionBaseMin: 410000,       // 기준소득월액 하한 (2026.7.1~2027.6.30)
    pensionBaseMax: 6590000,      // 기준소득월액 상한
    healthEmployee: 0.03595,      // 건강보험 근로자 3.595% (총 7.19%)
    healthEmployer: 0.03595,
    ltcRatio: 0.1314,             // 장기요양보험료 = 건강보험료 × 13.14%
    unemploymentEmployee: 0.009,  // 고용보험 실업급여 근로자 0.9%
    unemploymentEmployer: 0.009,
    employerStability: 0.0025,    // 고용안정·직업능력개발 사업주 (150인 미만 가정)
    industrialAccident: 0.007,    // 산재보험 사업주 (업종별 차이, 0.7% 가정)
    localIncomeTaxRate: 0.1       // 지방소득세 = 소득세의 10%
  };

  // 소득세법 제55조 기본세율 (2026년 귀속)
  var TAX_BRACKETS = [
    { upTo: 14000000, rate: 0.06, deduct: 0 },
    { upTo: 50000000, rate: 0.15, deduct: 1260000 },
    { upTo: 88000000, rate: 0.24, deduct: 5760000 },
    { upTo: 150000000, rate: 0.35, deduct: 15440000 },
    { upTo: 300000000, rate: 0.38, deduct: 19940000 },
    { upTo: 500000000, rate: 0.40, deduct: 25940000 },
    { upTo: 1000000000, rate: 0.42, deduct: 35940000 },
    { upTo: Infinity, rate: 0.45, deduct: 65940000 }
  ];

  function clamp(v, lo, hi) { return Math.min(Math.max(v, lo), hi); }

  /* ---------- 근로소득공제 (소득세법 제47조) ---------- */
  function earnedIncomeDeduction(gross) {
    var d;
    if (gross <= 5000000) d = gross * 0.70;
    else if (gross <= 15000000) d = 3500000 + (gross - 5000000) * 0.40;
    else if (gross <= 45000000) d = 7500000 + (gross - 15000000) * 0.15;
    else if (gross <= 100000000) d = 12000000 + (gross - 45000000) * 0.05;
    else d = 14750000 + (gross - 100000000) * 0.02;
    return Math.min(d, 20000000, gross);
  }

  /* ---------- 기본세율 산출세액 ---------- */
  function taxFromBase(base) {
    if (base <= 0) return 0;
    for (var i = 0; i < TAX_BRACKETS.length; i++) {
      var b = TAX_BRACKETS[i];
      if (base <= b.upTo) return Math.max(0, base * b.rate - b.deduct);
    }
    return 0;
  }

  /* ---------- 해당 과세표준의 한계세율 구간 ---------- */
  function marginalRate(base) {
    if (base <= 0) return { rate: 0.06, upTo: 14000000, over: 0 };
    var prev = 0;
    for (var i = 0; i < TAX_BRACKETS.length; i++) {
      var b = TAX_BRACKETS[i];
      if (base <= b.upTo) return { rate: b.rate, upTo: b.upTo === Infinity ? null : b.upTo, over: prev };
      prev = b.upTo;
    }
    return { rate: 0.45, upTo: null, over: 1000000000 };
  }

  /* ---------- 근로소득세액공제 (소득세법 제59조, 2026년 귀속) ---------- */
  function workTaxCredit(grossTax, grossIncome) {
    var credit = grossTax <= 1300000 ? grossTax * 0.55 : 715000 + (grossTax - 1300000) * 0.30;
    var limit;
    if (grossIncome <= 33000000) limit = 740000;
    else if (grossIncome <= 70000000) limit = Math.max(660000, 740000 - (grossIncome - 33000000) * 0.008);
    else if (grossIncome <= 120000000) limit = Math.max(500000, 660000 - (grossIncome - 70000000) * 0.5);
    else limit = Math.max(200000, 500000 - (grossIncome - 120000000) * 0.5);
    return Math.min(credit, limit, grossTax);
  }

  /* ---------- 4대보험 (근로자 / 사업주) ---------- */
  function socialInsurance(grossAnnual, rates) {
    var r = rates || RATES_2026;
    var monthly = grossAnnual / 12;
    if (!(grossAnnual > 0)) {
      var z = { pension: 0, health: 0, ltc: 0, unemployment: 0, total: 0 };
      var ez = { pension: 0, health: 0, ltc: 0, unemployment: 0, stability: 0, industrial: 0, total: 0 };
      return { monthly: 0, pensionBase: 0, employee: z, employer: ez };
    }
    var pensionBase = clamp(monthly, r.pensionBaseMin, r.pensionBaseMax);
    var employee = {
      pension: pensionBase * r.pensionEmployee * 12,
      health: monthly * r.healthEmployee * 12,
      ltc: 0,
      unemployment: monthly * r.unemploymentEmployee * 12
    };
    employee.ltc = employee.health * r.ltcRatio;
    employee.total = employee.pension + employee.health + employee.ltc + employee.unemployment;

    var employer = {
      pension: pensionBase * r.pensionEmployer * 12,
      health: monthly * r.healthEmployer * 12,
      ltc: 0,
      unemployment: monthly * r.unemploymentEmployer * 12,
      stability: monthly * r.employerStability * 12,
      industrial: monthly * r.industrialAccident * 12
    };
    employer.ltc = employer.health * r.ltcRatio;
    employer.total = employer.pension + employer.health + employer.ltc + employer.unemployment + employer.stability + employer.industrial;
    return { monthly: monthly, pensionBase: pensionBase, employee: employee, employer: employer };
  }

  /* ---------- 연간 세금·실수령 간이 추정 ---------- */
  function calcAnnual(grossAnnual, opts) {
    opts = opts || {};
    var dependents = Math.max(1, Math.floor(opts.dependents || 1));
    var rates = opts.rates || RATES_2026;
    var gross = Math.max(0, grossAnnual);

    var si = socialInsurance(gross, rates);
    var earnedDeduction = earnedIncomeDeduction(gross);
    var earnedIncome = gross - earnedDeduction;
    var personalDeduction = dependents * 1500000;
    var socialDeduction = si.employee.total; // 국민연금공제 + 건강·장기요양·고용보험료 특별소득공제
    var taxBase = Math.max(0, earnedIncome - personalDeduction - socialDeduction);
    var grossTax = taxFromBase(taxBase);
    var credit = workTaxCredit(grossTax, gross);
    var incomeTax = Math.max(0, grossTax - credit);
    var localTax = incomeTax * rates.localIncomeTaxRate;

    var totalDeduction = si.employee.total + incomeTax + localTax;
    var netAnnual = gross - totalDeduction;

    var marg = marginalRate(taxBase);
    return {
      gross: gross,
      dependents: dependents,
      social: si,
      earnedDeduction: earnedDeduction,
      earnedIncome: earnedIncome,
      personalDeduction: personalDeduction,
      socialDeduction: socialDeduction,
      taxBase: taxBase,
      grossTax: grossTax,
      workTaxCredit: credit,
      incomeTax: incomeTax,
      localTax: localTax,
      totalDeduction: totalDeduction,
      netAnnual: netAnnual,
      netMonthly: netAnnual / 12,
      effectiveTaxRate: gross > 0 ? (incomeTax + localTax) / gross : 0,
      marginal: marg
    };
  }

  /* ---------- 국세청 2024년 귀속 상위 % (천분위 구간 평균 + 공식 경계 보정) ---------- */
  function getOfficialAnchors(data) {
    var out = [];
    var o = data.national.official;
    for (var i = 0; i < o.length; i++) {
      var row = o[i];
      if (row.gt > 0 && row.topPct < 100) out.push({ gt: row.gt, topPct: row.topPct });
    }
    out.sort(function (a, b) { return a.gt - b.gt; });
    return out;
  }

  // 천분위 구간 평균(mid 위치)에 대한 단조 선형보간: 금액(원) -> 상위 %
  function bandTopPct(data, gross) {
    var bands = data.national.bands; // p 증가(상위 %) ↔ avg 감소
    if (gross >= bands[0].avg) return bands[0].mid * 0.5; // 최상단 구간 평균 초과 → 상위 0.025% 이내 처리용
    if (gross <= bands[bands.length - 1].avg) return 99.5;
    for (var i = 0; i < bands.length - 1; i++) {
      var a = bands[i], b = bands[i + 1];
      if (gross <= a.avg && gross >= b.avg) {
        if (a.avg === b.avg) return a.mid;
        return a.mid + (b.mid - a.mid) * (a.avg - gross) / (a.avg - b.avg);
      }
    }
    return 100;
  }

  // 공식 경계(4-2-4)에서 정확히 공표값, 구간 안은 천분위 곡선을 경계에 맞춰 보정한 단조보간
  function topPercent(gross, data) {
    data = data || global.YK_DATA;
    var anchors = getOfficialAnchors(data);
    var first = anchors[0]; // 1,000만
    var last = anchors[anchors.length - 1]; // 10억

    if (gross <= first.gt) {
      return {
        kind: 'below', pct: null,
        text: '상위 86.6% 초과 · 하위 13.4% 이내',
        short: '하위 13.4% 이내'
      };
    }
    if (gross >= last.gt) {
      return { kind: 'top', pct: last.topPct, text: '상위 0.025% 이내', short: '상위 0.025% 이내' };
    }
    // 구간 찾기
    var i = 0;
    for (; i < anchors.length - 1; i++) {
      if (gross >= anchors[i].gt && gross <= anchors[i + 1].gt) break;
    }
    var a = anchors[i], b = anchors[i + 1];
    var p;
    if (gross === a.gt) p = a.topPct;
    else if (gross === b.gt) p = b.topPct;
    else {
      var fa = bandTopPct(data, a.gt), fb = bandTopPct(data, b.gt), fx = bandTopPct(data, gross);
      if (fb === fa) p = a.topPct;
      else {
        var t = (fx - fa) / (fb - fa);
        t = clamp(t, 0, 1);
        p = a.topPct + t * (b.topPct - a.topPct);
      }
    }
    return {
      kind: 'pct', pct: p,
      text: p >= 0.1 ? '상위 약 ' + p.toFixed(1) + '%' : '상위 0.1% 이내',
      short: p >= 0.1 ? '상위 약 ' + p.toFixed(1) + '%' : '상위 0.1% 이내'
    };
  }

  /* ---------- 내 연봉 영끌 영수증 종합 ---------- */
  function receiptCalc(input) {
    var data = global.YK_DATA;
    var baseMan = Math.max(0, Number(input.baseMan) || 0);
    var bonusMan = Math.max(0, Number(input.bonusMan) || 0);
    var signingMan = Math.max(0, Number(input.signingMan) || 0);
    var nonTaxableMan = Math.max(0, Number(input.nonTaxableMan) || 0);
    var welfareMan = Math.max(0, Number(input.welfareMan) || 0);
    var dependents = Math.max(1, Math.floor(Number(input.dependents) || 1));
    var includeEmployer = input.includeEmployer !== false;

    var grossMan = baseMan + bonusMan + signingMan;
    var gross = grossMan * 10000;
    var annual = calcAnnual(gross, { dependents: dependents });

    var employerSocial = annual.social.employer.total;
    var severance = gross / 12; // 퇴직금 적립 추정: 연 총급여 ÷ 12
    var employerAdd = includeEmployer ? (severance + employerSocial) : 0;

    var totalComp = gross + nonTaxableMan * 10000 + welfareMan * 10000 + employerAdd;
    var top = topPercent(gross, data);

    // 권역 비교 (주소지 기준, 국세청 4-2-11)
    var regionName = input.region || '서울';
    var region = null;
    for (var i = 0; i < data.regions.length; i++) if (data.regions[i].name === regionName) region = data.regions[i];
    if (!region) region = data.regions[0];

    // 직군 비교 (고용노동부 2025.6)
    var jobKey = input.job || 'it';
    var group = null;
    for (var j = 0; j < data.jobs.groups.length; j++) if (data.jobs.groups[j].key === jobKey) group = data.jobs.groups[j];
    if (!group) group = data.jobs.groups[0];

    // 임금직업포털 (직군×직급, 2024 기준 추정)
    var clsf = input.clsf || '';
    var wwKey = group.wageworkGroup + '|' + clsf;
    var ww = data.wagework.combos[wwKey] || null;

    return {
      input: {
        baseMan: baseMan, bonusMan: bonusMan, signingMan: signingMan,
        nonTaxableMan: nonTaxableMan, welfareMan: welfareMan,
        dependents: dependents, includeEmployer: includeEmployer,
        region: region.name, job: jobKey, clsf: clsf
      },
      grossMan: grossMan,
      gross: gross,
      annual: annual,
      top: top,
      nonTaxableMan: nonTaxableMan,
      welfareMan: welfareMan,
      severance: includeEmployer ? severance : 0,
      employerSocial: includeEmployer ? employerSocial : 0,
      includeEmployer: includeEmployer,
      totalComp: totalComp,
      totalCompMan: totalComp / 10000,
      region: region,
      regionDeltaPct: region.avg > 0 ? (grossMan / region.avg - 1) * 100 : null,
      nationalDeltaPct: data.regionNational.avg > 0 ? (grossMan / data.regionNational.avg - 1) * 100 : null,
      medianDeltaPct: data.national.medianEstimate > 0 ? (grossMan / (data.national.medianEstimate / 10000) - 1) * 100 : null,
      jobGroup: group,
      wagework: ww,
      wageworkKey: wwKey
    };
  }

  /* ---------- 사이닝보너스 세금·실수령 ---------- */
  function signingCalc(input) {
    var salaryMan = Math.max(0, Number(input.salaryMan) || 0);
    var bonusMan = Math.max(0, Number(input.bonusMan) || 0);
    var dependents = Math.max(1, Math.floor(Number(input.dependents) || 1));

    var base = calcAnnual(salaryMan * 10000, { dependents: dependents });
    var withBonus = calcAnnual((salaryMan + bonusMan) * 10000, { dependents: dependents });

    var delta = {
      incomeTax: withBonus.incomeTax - base.incomeTax,
      localTax: withBonus.localTax - base.localTax,
      social: withBonus.social.employee.total - base.social.employee.total,
      pension: withBonus.social.employee.pension - base.social.employee.pension,
      health: withBonus.social.employee.health - base.social.employee.health,
      ltc: withBonus.social.employee.ltc - base.social.employee.ltc,
      unemployment: withBonus.social.employee.unemployment - base.social.employee.unemployment
    };
    var bonusWon = bonusMan * 10000;
    var net = bonusWon - delta.incomeTax - delta.localTax - delta.social;
    var totalDeduction = bonusWon - net;

    // 2년에 나눠 받을 때(같은 연봉·같은 세법 가정) 비교
    var half = calcAnnual((salaryMan + bonusMan / 2) * 10000, { dependents: dependents });
    var splitTwoYearTax = 2 * (half.incomeTax + half.localTax) - 2 * (base.incomeTax + base.localTax);

    return {
      input: { salaryMan: salaryMan, bonusMan: bonusMan, dependents: dependents },
      base: base,
      withBonus: withBonus,
      delta: delta,
      bonusWon: bonusWon,
      net: net,
      effectiveDeductionRate: bonusWon > 0 ? totalDeduction / bonusWon : 0,
      baseMarginal: base.marginal,
      newMarginal: withBonus.marginal,
      splitTwoYearTax: splitTwoYearTax
    };
  }

  /* ---------- 사이닝보너스 중도퇴사 반환(클로백) ---------- */
  function clawbackCalc(input) {
    var amountMan = Math.max(0, Number(input.amountMan) || 0);
    var required = Math.max(0, Math.floor(Number(input.requiredMonths) || 0));
    var actual = Math.max(0, Math.floor(Number(input.actualMonths) || 0));
    var basis = input.basis === 'net' ? 'net' : 'gross';      // gross: 세전 금액 기준, net: 세후 실수령액 기준
    var method = input.method === 'full' ? 'full' : 'prorata'; // prorata: 일할 계산, full: 전액 반환
    var salaryMan = Math.max(0, Number(input.salaryMan) || 0);
    var dependents = Math.max(1, Math.floor(Number(input.dependents) || 1));

    var amountWon = amountMan * 10000;
    var done = required > 0 && actual >= required;
    var ratio = done ? 0 : (method === 'full' ? 1 : (required > 0 ? clamp((required - actual) / required, 0, 1) : 0));

    var sign = signingCalc({ salaryMan: salaryMan, bonusMan: amountMan, dependents: dependents });
    var netReceived = sign.net; // 세후 실수령 추정
    var baseAmount = basis === 'net' ? netReceived : amountWon;
    var returnAmount = baseAmount * ratio;

    var taxPaid = sign.delta.incomeTax + sign.delta.localTax; // 이 보너스로 더 낸 소득세+지방소득세 추정
    var refundableTax = taxPaid * ratio;

    return {
      input: {
        amountMan: amountMan, requiredMonths: required, actualMonths: actual,
        basis: basis, method: method, salaryMan: salaryMan, dependents: dependents
      },
      done: done,
      monthsLeft: Math.max(0, required - actual),
      ratio: ratio,
      amountWon: amountWon,
      netReceived: netReceived,
      sign: sign,
      baseAmount: baseAmount,
      returnAmount: returnAmount,
      taxPaid: taxPaid,
      refundableTax: refundableTax,
      taxPaidSocial: sign.delta.social
    };
  }

  /* ---------- 포맷 도우미 ---------- */
  function fmtMan(man, opt) {
    opt = opt || {};
    var n = Number(man);
    if (!isFinite(n)) return '—';
    var digits = opt.decimals != null ? opt.decimals : (Math.abs(n) >= 100 ? 0 : 1);
    var s = n.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
    return s + (opt.unit === false ? '' : '만원');
  }
  function fmtWon(won) {
    var n = Number(won);
    if (!isFinite(n)) return '—';
    return Math.round(n).toLocaleString('ko-KR') + '원';
  }
  function fmtWonToMan(won) {
    var man = won / 10000;
    var digits = Math.abs(man) >= 100 ? 0 : 1;
    return man.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + '만원';
  }
  function fmtPct(v, digits) {
    var n = Number(v);
    if (!isFinite(n)) return '—';
    return (n > 0 ? '+' : (n < 0 ? '−' : '')) + Math.abs(n).toFixed(digits == null ? 1 : digits) + '%';
  }
  function fmtRate(r) {
    var p = r * 100;
    return (Math.round(p * 10) / 10).toLocaleString('ko-KR') + '%';
  }

  global.YK = {
    RATES_2026: RATES_2026,
    TAX_BRACKETS: TAX_BRACKETS,
    earnedIncomeDeduction: earnedIncomeDeduction,
    taxFromBase: taxFromBase,
    marginalRate: marginalRate,
    workTaxCredit: workTaxCredit,
    socialInsurance: socialInsurance,
    calcAnnual: calcAnnual,
    topPercent: topPercent,
    bandTopPct: bandTopPct,
    receiptCalc: receiptCalc,
    signingCalc: signingCalc,
    clawbackCalc: clawbackCalc,
    fmtMan: fmtMan,
    fmtWon: fmtWon,
    fmtWonToMan: fmtWonToMan,
    fmtPct: fmtPct,
    fmtRate: fmtRate
  };
})(typeof window !== 'undefined' ? window : globalThis);
