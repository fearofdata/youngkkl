/* youngkkl — 페이지별 UI 로직 (index / signing-bonus / signing-bonus-clawback) */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var D = window.YK_DATA;

  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.classList.remove('on'); }, 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', '');
    ta.style.position = 'fixed'; ta.style.left = '-9999px';
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    return ok;
  }

  function deltaClass(v) { return v >= 0 ? 'delta up' : 'delta down'; }

  /* ==================== MAIN ==================== */
  function initMain() {
    if (!$('inBase')) return;

    // selects from data
    var regionSel = $('inRegion');
    regionSel.innerHTML = D.regions.map(function (r) {
      return '<option value="' + r.name + '"' + (r.name === '서울' ? ' selected' : '') + '>' + r.name + ' (' + r.avg.toFixed(1) + '만원)</option>';
    }).join('');
    var jobSel = $('inJob');
    jobSel.innerHTML = D.jobs.groups.map(function (g) {
      return '<option value="' + g.key + '"' + (g.key === 'it' ? ' selected' : '') + '>' + g.name + '</option>';
    }).join('');
    var clsfSel = $('inClsf');
    var hints = D.wagework.meta.labels.clsfHint;
    clsfSel.innerHTML = '<option value="">선택 안 함</option>' + D.wagework.meta.labels.clsf.map(function (c, i) {
      return '<option value="' + c + '"' + (c === '2단계' ? ' selected' : '') + '>' + c + ' · ' + hints[i] + '</option>';
    }).join('');

    // static tables
    var sidoBody = $('sidoTableBody');
    if (sidoBody) {
      sidoBody.innerHTML = D.regions.map(function (r) {
        return '<tr data-region="' + r.name + '"><td>' + r.rank + '. ' + r.name + '</td><td class="n">' + r.avg.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '</td><td class="n">' + r.median.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '</td><td class="n">' + r.over100mPct.toFixed(1) + '%</td><td class="n">' + (r.workplaceAvg != null ? r.workplaceAvg.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—') + '</td><td class="n">' + r.workers.toLocaleString('ko-KR') + '</td></tr>';
      }).join('');
    }

    var jobBody = $('jobTableBody');
    if (jobBody) {
      var flat = D.jobs.groups.map(function (g) {
        var r0 = g.rows[0];
        return { group: g, code: r0.code, name: r0.name, annual: r0.annualMan, workers: r0.workers };
      }).sort(function (a, b) { return b.annual - a.annual; });
      jobBody.innerHTML = flat.map(function (x) {
        return '<tr data-job="' + x.group.key + '"><td>' + x.group.name + '</td><td>' + x.code + ' ' + x.name + '</td><td class="n">' + x.annual.toLocaleString('ko-KR') + '만원</td><td class="n">' + (x.workers ? x.workers.toLocaleString('ko-KR') : '—') + '</td></tr>';
      }).join('');
    }

    var indBody = $('industryTableBody');
    if (indBody) {
      indBody.innerHTML = D.industries.rows.map(function (r) {
        return '<tr><td>' + r['산업'] + '</td><td class="n">' + r['정액급여_중위수_천원'].toLocaleString('ko-KR') + '</td><td class="n">' + r['정액급여_중위수_연환산_만원'].toLocaleString('ko-KR', { maximumFractionDigits: 0 }) + '</td><td class="n">' + r['정액급여_평균_천원'].toLocaleString('ko-KR') + '</td><td class="n">' + r['정액급여_상대표준오차_pct'] + '%</td></tr>';
      }).join('');
    }

    function readInputs() {
      return {
        baseMan: parseFloat($('inBase').value) || 0,
        bonusMan: parseFloat($('inBonus').value) || 0,
        signingMan: parseFloat($('inSigning').value) || 0,
        nonTaxableMan: parseFloat($('inNonTax').value) || 0,
        welfareMan: parseFloat($('inWelfare').value) || 0,
        dependents: parseInt($('inDependents').value, 10) || 1,
        includeEmployer: $('inEmployer').checked,
        region: regionSel.value,
        job: jobSel.value,
        clsf: clsfSel.value
      };
    }

    var last = null;

    function render() {
      var r = YK.receiptCalc(readInputs());
      last = r;
      var A = r.annual;

      // ① total gross
      $('bigGross').textContent = YK.fmtMan(r.grossMan, { decimals: 0 });
      $('topPill').textContent = (r.top.kind === 'pct' ? '국세청 기준 ' : '국세청 기준 ') + r.top.short;
      $('grossSub').innerHTML = '전국 평균 4,475만원 대비 <strong>' + YK.fmtPct(r.nationalDeltaPct) + '</strong> · 전국 중위 약 3,387만원 대비 <strong>' + YK.fmtPct(r.medianDeltaPct) + '</strong>';
      $('regionSub').innerHTML = r.region.name + ' 평균 ' + YK.fmtMan(r.region.avg, { decimals: 1 }) + ' 대비 <strong>' + YK.fmtPct(r.regionDeltaPct) + '</strong>';

      // position bar (0=하위, 100=상위)
      var pctTop = r.top.kind === 'pct' ? r.top.pct : (r.top.kind === 'top' ? 0.025 : 86.64);
      var pos = Math.max(0.005, Math.min(0.995, 1 - pctTop / 100));
      $('pbMe').style.left = (pos * 100).toFixed(2) + '%';
      var meanTop = YK.topPercent(D.national.mean);
      var meanPos = 1 - (meanTop.pct || 35.2) / 100;
      $('pbMean').style.left = (meanPos * 100).toFixed(2) + '%';
      $('pbMeText').textContent = '내 총급여 ' + YK.fmtMan(r.grossMan, { decimals: 0 });
      $('pbMeanText').textContent = '평균 4,475만';
      $('pbMedText').textContent = '중위 약 3,387만';

      // ② total comp
      $('bigComp').textContent = YK.fmtMan(r.totalCompMan, { decimals: 0 });
      var compRows = [
        { l: '총급여 (원천징수 기준)', v: YK.fmtMan(r.grossMan, { decimals: 0 }), cls: '' },
        { l: '비과세 수당 (식대 등)', v: '+' + YK.fmtMan(r.nonTaxableMan, { decimals: 0 }), cls: '' },
        { l: '복지포인트·기타 현금성', v: '+' + YK.fmtMan(r.welfareMan, { decimals: 0 }), cls: '' }
      ];
      if (r.includeEmployer) {
        compRows.push({ l: '퇴직금 적립 (연 총급여÷12 추정)', v: '+' + YK.fmtMan(r.severance / 10000, { decimals: 0 }), cls: '' });
        compRows.push({ l: '사업주 4대보험 부담 (추정)', v: '+' + YK.fmtMan(r.employerSocial / 10000, { decimals: 0 }), cls: '' });
      }
      $('compRows').innerHTML = compRows.map(function (x) {
        return '<div class="row ' + x.cls + '"><span class="r-label">' + x.l + '</span><span class="r-val">' + x.v + '</span></div>';
      }).join('');

      // ③ net
      $('bigNetMonth').textContent = YK.fmtWonToMan(A.netMonthly);
      $('bigNetYear').textContent = '연 ' + YK.fmtWonToMan(A.netAnnual);
      var e = A.social.employee;
      var ded = [
        ['국민연금 <small>4.75% · 기준소득월액 상한 659만</small>', e.pension],
        ['건강보험 <small>3.595%</small>', e.health],
        ['장기요양 <small>건강보험료×13.14%</small>', e.ltc],
        ['고용보험 <small>0.9%</small>', e.unemployment],
        ['소득세 <small>근로소득공제·근로소득세액공제 반영 추정</small>', A.incomeTax],
        ['지방소득세 <small>소득세의 10%</small>', A.localTax]
      ];
      $('deductRows').innerHTML = ded.map(function (x) {
        return '<div class="row minus"><span class="r-label">' + x[0] + '</span><span class="r-val">−' + YK.fmtWonToMan(x[1]) + '</span></div>';
      }).join('') + '<div class="row total"><span class="r-label">공제 합계</span><span class="r-val">−' + YK.fmtWonToMan(A.totalDeduction) + '</span></div>';

      // ---- region compare ----
      var reg = r.region;
      $('cmpRegionTitle').textContent = reg.name + ' 거주 근로자 평균';
      $('cmpRegionAvg').innerHTML = reg.avg.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '만원<span class="delta ' + (r.regionDeltaPct >= 0 ? 'up' : 'down') + '">내 총급여 ' + YK.fmtPct(r.regionDeltaPct) + '</span>';
      $('cmpRegionRows').innerHTML =
        '<div class="row"><span class="r-label">전국 평균 4,475만원 대비</span><span class="r-val">' + YK.fmtPct(r.nationalDeltaPct) + '</span></div>' +
        '<div class="row"><span class="r-label">전국 중위 약 3,387만원 대비</span><span class="r-val">' + YK.fmtPct(r.medianDeltaPct) + '</span></div>' +
        '<div class="row"><span class="r-label">시도 평균 순위</span><span class="r-val">' + reg.rank + '위 / 17개 시도</span></div>' +
        '<div class="row"><span class="r-label">이 지역 1억 초과 비중</span><span class="r-val">' + reg.over100mPct.toFixed(1) + '%</span></div>' +
        '<div class="row"><span class="r-label">중위(추정)</span><span class="r-val">' + reg.median.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '만원</span></div>';

      // highlight sido row
      Array.prototype.forEach.call(document.querySelectorAll('#sidoTableBody tr'), function (tr) {
        tr.classList.toggle('me', tr.getAttribute('data-region') === reg.name);
      });

      // ---- job compare ----
      var g = r.jobGroup;
      var rep = g.rows[0];
      $('cmpJobTitle').textContent = g.name + ' 평균';
      $('cmpJobAvg').innerHTML = rep.annualMan.toLocaleString('ko-KR') + '만원<span class="delta ' + (r.grossMan >= rep.annualMan ? 'up' : 'down') + '">내 총급여 ' + YK.fmtPct((r.grossMan / rep.annualMan - 1) * 100) + '</span>';
      $('cmpJobRows').innerHTML = g.rows.map(function (row) {
        var d = (r.grossMan / row.annualMan - 1) * 100;
        return '<div class="row"><span class="r-label">' + row.code + ' ' + row.name + '</span><span class="r-val">' + row.annualMan.toLocaleString('ko-KR') + '만원 · ' + YK.fmtPct(d) + '</span></div>';
      }).join('');
      $('cmpJobMeta').textContent = rep.code + ' ' + rep.name + ' 기준 · 연환산(월 임금총액×12)';

      // highlight job row
      Array.prototype.forEach.call(document.querySelectorAll('#jobTableBody tr'), function (tr) {
        tr.classList.toggle('me', tr.getAttribute('data-job') === g.key);
      });

      // ---- wagework quartile ----
      var ww = r.wagework;
      if (ww && ww.available) {
        $('wwBody').hidden = false;
        $('wwEmpty').hidden = true;
        $('wwTitle').textContent = ww.jbgp + ' ' + ww.clsf + ' (' + D.wagework.meta.labels.clsfHint[D.wagework.meta.labels.clsf.indexOf(ww.clsf)] + ')';
        $('wwAvg').innerHTML = '중위 <strong>' + YK.fmtMan(ww.median, { decimals: 0 }) + '</strong> · 평균 ' + YK.fmtMan(ww.avg, { decimals: 0 });
        var lo = Math.min(ww.p25, r.grossMan) * 0.95;
        var hi = Math.max(ww.p75, ww.avg, r.grossMan) * 1.05;
        var span = hi - lo || 1;
        function pct(v) { return Math.max(0, Math.min(100, (v - lo) / span * 100)); }
        $('qbRange').style.left = pct(ww.p25) + '%';
        $('qbRange').style.width = Math.max(0, pct(ww.p75) - pct(ww.p25)) + '%';
        $('qbMed').style.left = pct(ww.median) + '%';
        $('qbAvg').style.left = pct(ww.avg) + '%';
        $('qbMe').style.left = pct(r.grossMan) + '%';
        $('qbLegend').innerHTML = '<span>하위 25% <b>' + YK.fmtMan(ww.p25, { decimals: 0 }) + '</b></span><span>중위 <b>' + YK.fmtMan(ww.median, { decimals: 0 }) + '</b></span><span>평균 <b>' + YK.fmtMan(ww.avg, { decimals: 0 }) + '</b></span><span>상위 25% <b>' + YK.fmtMan(ww.p75, { decimals: 0 }) + '</b></span><span style="color:var(--ink);font-weight:700">내 총급여 <b>' + YK.fmtMan(r.grossMan, { decimals: 0 }) + '</b></span>';
        $('wwSizeRows').innerHTML = ww.size.map(function (s) {
          return '<div class="row"><span class="r-label">' + s.label + '</span><span class="r-val">중위 ' + YK.fmtMan(s.median, { decimals: 0 }) + ' <small>(' + YK.fmtMan(s.p25, { decimals: 0 }) + '~' + YK.fmtMan(s.p75, { decimals: 0 }) + ')</small></span></div>';
        }).join('');
        $('wwFoot').textContent = '고용노동부 임금직업포털 — 2024년 기준 추정 · 상용근로자 100인 이상 전일제 · 정액급여+특별급여(초과급여 제외) · 표본 60명 이상 · 상대표준오차 ' + (ww.rse != null ? ww.rse + '%' : '—') + '. 국세청 총급여와 모집단·정의가 달라 서로 다른 기준이에요.';
      } else {
        $('wwBody').hidden = true;
        $('wwEmpty').hidden = false;
        $('wwEmpty').innerHTML = '<b>' + (g.wageworkGroup) + ' ' + ($('inClsf').value || '—') + '</b> 조합은 표본이 적어 임금직업포털에 정보가 없어요.<br>위 고용노동부 2025 평균 비교로만 봐주세요.';
      }
    }

    ['inBase', 'inBonus', 'inSigning', 'inNonTax', 'inWelfare', 'inDependents', 'inEmployer', 'inRegion', 'inJob', 'inClsf'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('input', render);
      el.addEventListener('change', render);
    });

    $('btnSave').addEventListener('click', function () {
      if (!last) return;
      var c = YKImage.draw('main', last);
      YKImage.download(c, 'youngkkl-receipt.png').then(function () { toast('영수증 PNG(1080×1920)를 저장했어요'); });
    });
    $('btnCopy').addEventListener('click', function () {
      copyText(location.href.split('#')[0]).then(function (ok) {
        toast(ok ? '링크를 복사했어요. 금액은 링크에 담기지 않아요.' : '복사가 안 되면 주소창의 링크를 복사해 주세요.');
      });
    });

    render();
  }

  /* ==================== SIGNING BONUS ==================== */
  function initSigning() {
    if (!$('sbSalary')) return;
    var last = null;

    function read() {
      return {
        salaryMan: parseFloat($('sbSalary').value) || 0,
        bonusMan: parseFloat($('sbBonus').value) || 0,
        dependents: parseInt($('sbDependents').value, 10) || 1
      };
    }
    function render() {
      var s = YK.signingCalc(read());
      last = s;
      $('sbBaseRate').textContent = YK.fmtRate(s.baseMarginal.rate);
      $('sbNewRate').textContent = YK.fmtRate(s.newMarginal.rate);
      $('sbBaseRateSub').textContent = s.base.taxBase > 0 ? '과세표준 ' + YK.fmtWonToMan(s.base.taxBase) : '과세표준 없음';
      $('sbNewRateSub').textContent = '과세표준 ' + YK.fmtWonToMan(s.withBonus.taxBase);
      $('sbBigNet').textContent = YK.fmtWonToMan(s.net);
      $('sbDeductRate').textContent = '실효 공제율 ' + (s.effectiveDeductionRate * 100).toFixed(1) + '%';
      $('sbRows').innerHTML = [
        ['사이닝보너스 (세전)', YK.fmtWonToMan(s.bonusWon), ''],
        ['추가 소득세', '−' + YK.fmtWonToMan(s.delta.incomeTax), 'minus'],
        ['추가 지방소득세 (소득세의 10%)', '−' + YK.fmtWonToMan(s.delta.localTax), 'minus'],
        ['4대보험 추가 부담 (근로자)', '−' + YK.fmtWonToMan(s.delta.social), 'minus'],
        ['예상 실수령액', YK.fmtWonToMan(s.net), 'total']
      ].map(function (x) {
        return '<div class="row ' + x[2] + '"><span class="r-label">' + x[0] + '</span><span class="r-val">' + x[1] + '</span></div>';
      }).join('');
      $('sbDetailRows').innerHTML = [
        ['국민연금 추가', s.delta.pension],
        ['건강보험 추가', s.delta.health],
        ['장기요양 추가', s.delta.ltc],
        ['고용보험 추가', s.delta.unemployment]
      ].map(function (x) {
        return '<div class="row"><span class="r-label">' + x[0] + '</span><span class="r-val">−' + YK.fmtWonToMan(x[1]) + '</span></div>';
      }).join('');
      var lump = s.delta.incomeTax + s.delta.localTax;
      $('sbSplitCompare').innerHTML = '한 해에 몰아 받으면 <strong>' + YK.fmtWonToMan(lump) + '</strong> · 2년에 나눠 받으면 <strong>' + YK.fmtWonToMan(s.splitTwoYearTax) + '</strong> <span class="muted">(소득세+지방소득세, 같은 연봉 가정)</span>';
      $('sbSplitTip').textContent = s.splitTwoYearTax < lump ? '나눠 받으면 세금이 약 ' + YK.fmtWonToMan(lump - s.splitTwoYearTax) + ' 줄어들 수 있어요.' : '이 조건에서는 나눠 받아도 세금 차이가 거의 없어요.';
      $('sbBaseRow').innerHTML = '기존 연봉 ' + YK.fmtMan(s.input.salaryMan, { decimals: 0 }) + ' 기준 소득세 ' + YK.fmtWonToMan(s.base.incomeTax + s.base.localTax) + ' → 합산 후 ' + YK.fmtWonToMan(s.withBonus.incomeTax + s.withBonus.localTax);
    }

    ['sbSalary', 'sbBonus', 'sbDependents'].forEach(function (id) {
      $(id).addEventListener('input', render);
      $(id).addEventListener('change', render);
    });
    $('sbSave').addEventListener('click', function () {
      if (!last) return;
      var c = YKImage.draw('signing', last);
      YKImage.download(c, 'youngkkl-signing-bonus.png').then(function () { toast('결과 영수증 PNG를 저장했어요'); });
    });
    render();
  }

  /* ==================== CLAWBACK ==================== */
  function initClawback() {
    if (!$('cbAmount')) return;
    var last = null;
    function read() {
      var basisEl = document.querySelector('input[name="cbBasis"]:checked');
      var methodEl = document.querySelector('input[name="cbMethod"]:checked');
      return {
        amountMan: parseFloat($('cbAmount').value) || 0,
        requiredMonths: parseInt($('cbRequired').value, 10) || 0,
        actualMonths: parseInt($('cbActual').value, 10) || 0,
        basis: basisEl ? basisEl.value : 'gross',
        method: methodEl ? methodEl.value : 'prorata',
        salaryMan: parseFloat($('cbSalary').value) || 0,
        dependents: parseInt($('cbDependents').value, 10) || 1
      };
    }
    function render() {
      var k = YK.clawbackCalc(read());
      last = k;
      $('cbBig').textContent = k.done ? '0만원' : YK.fmtWonToMan(k.returnAmount);
      $('cbSummary').textContent = k.done ? '의무근무 기간을 채웠어요. 반환액은 0원이에요.' : ('받은 금액 ' + YK.fmtMan(k.input.amountMan, { decimals: 0 }) + ' × ' + (k.ratio * 100).toFixed(1) + '% (' + (k.input.method === 'full' ? '전액 반환' : '일할 계산') + ' · ' + (k.input.basis === 'net' ? '세후 실수령액 기준' : '세전 금액 기준') + ')');
      $('cbLeft').textContent = k.monthsLeft + '개월';
      $('cbRatio').textContent = (k.ratio * 100).toFixed(1) + '%';
      $('cbNet').textContent = YK.fmtWonToMan(k.netReceived);
      $('cbTaxPaid').textContent = YK.fmtWonToMan(k.taxPaid);
      $('cbRefund').textContent = YK.fmtWonToMan(k.refundableTax);
      $('cbBasisNote').innerHTML = k.input.basis === 'net'
        ? '세후 실수령액 기준이에요. 실수령 추정 ' + YK.fmtWonToMan(k.netReceived) + '의 ' + (k.ratio * 100).toFixed(1) + '%를 돌려주게 돼요. 이미 낸 소득세는 반환과 별도로 경정청구해서 돌려받아야 해요.'
        : '세전 금액 기준이에요. 돌려준 금액만큼 근로소득이 줄어든 것이라, 이미 낸 소득세·지방소득세 약 ' + YK.fmtWonToMan(k.refundableTax) + '을 경정청구로 돌려받을 수 있어요(추정).';
      $('cbSocialNote').textContent = '이 보너스로 더 냈던 4대보험료 추정 ' + YK.fmtWonToMan(k.taxPaidSocial) + '은 회사가 보수총액을 수정 신고하면 정산될 수 있어요. 건강보험공단·회사에 확인해 보세요.';
    }
    ['cbAmount', 'cbRequired', 'cbActual', 'cbSalary', 'cbDependents'].forEach(function (id) {
      $(id).addEventListener('input', render);
      $(id).addEventListener('change', render);
    });
    Array.prototype.forEach.call(document.querySelectorAll('input[name="cbBasis"], input[name="cbMethod"]'), function (el) {
      el.addEventListener('change', render);
    });
    $('cbSave').addEventListener('click', function () {
      if (!last) return;
      var c = YKImage.draw('clawback', last);
      YKImage.download(c, 'youngkkl-clawback.png').then(function () { toast('결과 영수증 PNG를 저장했어요'); });
    });
    render();
  }

  document.addEventListener('DOMContentLoaded', function () {
    var page = document.body.getAttribute('data-page');
    if (page === 'main') initMain();
    else if (page === 'signing') initSigning();
    else if (page === 'clawback') initClawback();
  });
})();
