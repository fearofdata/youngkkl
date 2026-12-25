/* youngkkl — 영수증 이미지(1080×1920 Canvas PNG) 그리기 */
(function (global) {
  'use strict';

  var W = 1080, H = 1920, ML = 72, MR = 72, CW = W - ML - MR;
  var PAPER = '#f8f6f0', INK = '#141414', SOFT = '#3b3a37', MUTED = '#77736c', LINE = '#bdb7aa';
  var SANS = '"Noto Sans CJK KR", "Apple SD Gothic Neo", "Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif';
  var MONO = '"Noto Sans Mono CJK KR", "SFMono-Regular", "Menlo", "Consolas", monospace';

  function font(size, weight, mono) {
    return (weight || 500) + ' ' + size + 'px ' + (mono ? MONO : SANS);
  }
  function line(ctx, y, dash) {
    ctx.save();
    ctx.beginPath();
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 2;
    if (dash) ctx.setLineDash([10, 8]);
    ctx.moveTo(ML, y); ctx.lineTo(W - MR, y); ctx.stroke();
    ctx.restore();
  }
  function txt(ctx, s, x, y, o) {
    o = o || {};
    ctx.save();
    ctx.font = font(o.size || 28, o.weight || 500, o.mono);
    ctx.fillStyle = o.color || INK;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'alphabetic';
    ctx.fillText(String(s), x, y);
    ctx.restore();
  }
  function fitText(ctx, s, maxW, size, weight, mono) {
    var w = (size -= 2);
    return w;
  }
  function wrapText(ctx, s, x, y, maxW, lh, o) {
    o = o || {};
    ctx.save();
    ctx.font = font(o.size || 22, o.weight || 500, o.mono);
    ctx.fillStyle = o.color || MUTED;
    ctx.textAlign = o.align || 'left';
    var words = String(s).split(' ');
    var cur = '', yy = y;
    for (var i = 0; i < words.length; i++) {
      var test = cur ? cur + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxW && cur) {
        ctx.fillText(cur, x, yy); yy += lh; cur = words[i];
      } else cur = test;
    }
    if (cur) ctx.fillText(cur, x, yy);
    ctx.restore();
    return yy + lh;
  }

  function base(ctx, headTitle, headSub) {
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(24, 24, W - 48, H - 48);
    // top brand line
    txt(ctx, 'YOUNGKKL RECEIPT', ML, 86, { size: 26, weight: 700, mono: true, color: MUTED });
    txt(ctx, 'youngkkl', W - MR, 86, { size: 26, weight: 700, mono: true, color: MUTED, align: 'right' });
    line(ctx, 112, false);
    txt(ctx, headTitle, ML, 196, { size: 64, weight: 800 });
    txt(ctx, headSub || '2026.12.25 기준 · 국세청 2024년 귀속 · 고용노동부 2025.6', W - MR, 240, { size: 23, color: MUTED, align: 'right' });
    line(ctx, 272, true);
  }

  function kicker(ctx, y, ko, en) {
    txt(ctx, ko, ML, y, { size: 30, weight: 700 });
    if (en) txt(ctx, en, W - MR, y, { size: 21, weight: 600, mono: true, color: MUTED, align: 'right' });
  }

  function rowsBlock(ctx, y, rows, o) {
    o = o || {};
    var gap = o.gap || 46;
    rows.forEach(function (r) {
      txt(ctx, r.label, ML, y, { size: o.size || 27, color: r.strong ? INK : SOFT, weight: r.strong ? 700 : 500 });
      txt(ctx, r.value, W - MR, y, { size: o.size || 27, weight: r.strong ? 700 : 600, mono: true, align: 'right' });
      y += gap;
    });
    return y;
  }

  function posBar(ctx, y, pos, ticks) {
    var x0 = ML, x1 = W - MR, h = 22;
    ctx.save();
    ctx.fillStyle = '#e7e3d8'; ctx.fillRect(x0, y, x1 - x0, h);
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(x0, y, x1 - x0, h);
    (ticks || []).forEach(function (t) {
      var x = x0 + (x1 - x0) * t.p;
      ctx.beginPath(); ctx.setLineDash(t.dash === false ? [] : [6, 5]);
      ctx.moveTo(x, y - 8); ctx.lineTo(x, y + h + 8); ctx.stroke();
    });
    var mx = x0 + (x1 - x0) * pos;
    ctx.setLineDash([]); ctx.lineWidth = 5; ctx.strokeStyle = INK;
    ctx.beginPath(); ctx.moveTo(mx, y - 16); ctx.lineTo(mx, y + h + 16); ctx.stroke();
    ctx.restore();
    return y + h;
  }

  function drawMain(ctx, r) {
    base(ctx, '내 연봉 영끌 영수증', '2026.12.25 기준 · 국세청 2024년 귀속');
    var y = 340;
    kicker(ctx, y, '01 · 총급여 (원천징수 기준)', 'TOTAL GROSS PAY');
    txt(ctx, YK.fmtMan(r.grossMan, { decimals: 0 }), ML, 470, { size: 116, weight: 700, mono: true });
    // pill
    var pill = '국세청 기준 ' + r.top.short;
    ctx.save(); ctx.font = font(32, 700); var pw = ctx.measureText(pill).width + 34;
    ctx.fillStyle = INK; ctx.fillRect(ML, 500, pw, 52);
    ctx.fillStyle = PAPER; ctx.textBaseline = 'middle'; ctx.fillText(pill, ML + 17, 527); ctx.restore();

    // position bar: 0 (하위) -> 100 (상위)
    var pctTop = r.top.kind === 'pct' ? r.top.pct : (r.top.kind === 'top' ? 0.025 : 86.64);
    var pos = Math.max(0.01, Math.min(0.99, 1 - pctTop / 100));
    posBar(ctx, 600, pos, [{ p: 0.5 }, { p: 0.65, dash: false }]);
    txt(ctx, '하위 0%', ML, 660, { size: 21, color: MUTED, mono: true });
    txt(ctx, '상위 0%', W - MR, 660, { size: 21, color: MUTED, mono: true, align: 'right' });
    txt(ctx, '중위 3,387만', ML + CW * 0.5, 660, { size: 21, color: MUTED, mono: true, align: 'center' });
    txt(ctx, '전국 평균 4,475만원 대비 ' + YK.fmtPct(r.nationalDeltaPct) + ' · 중위 약 3,387만원 대비 ' + YK.fmtPct(r.medianDeltaPct), ML, 712, { size: 26, color: SOFT });
    txt(ctx, r.region.name + ' 평균 ' + YK.fmtMan(r.region.avg, { decimals: 1 }) + ' 대비 ' + YK.fmtPct(r.regionDeltaPct), ML, 752, { size: 26, color: SOFT });
    line(ctx, 792, true);

    // 02
    kicker(ctx, 840, '02 · 진짜 영끌 총보상', 'TOTAL COMPENSATION');
    txt(ctx, YK.fmtMan(r.totalCompMan, { decimals: 0 }), ML, 964, { size: 110, weight: 700, mono: true });
    var yy = 1022;
    var rows = [{ label: '총급여 (원천징수 기준)', value: YK.fmtMan(r.grossMan, { decimals: 0 }) },
      { label: '비과세 수당 (식대 등)', value: '+' + YK.fmtMan(r.nonTaxableMan, { decimals: 0 }) },
      { label: '복지포인트·기타 현금성', value: '+' + YK.fmtMan(r.welfareMan, { decimals: 0 }) }];
    if (r.includeEmployer) {
      rows.push({ label: '퇴직금 적립 (연 총급여÷12 추정)', value: '+' + YK.fmtMan(r.severance / 10000, { decimals: 0 }) });
      rows.push({ label: '사업주 4대보험 부담 (추정)', value: '+' + YK.fmtMan(r.employerSocial / 10000, { decimals: 0 }) });
    }
    yy = rowsBlock(ctx, yy, rows, { gap: 42, size: 26 });
    txt(ctx, '* 회사부담은 추정치 · 순위 비교는 ① 총급여 기준', ML, yy + 2, { size: 21, color: MUTED });
    line(ctx, yy + 40, true);

    // 03
    var y3 = yy + 98;
    kicker(ctx, y3, '03 · 예상 실수령 (연 / 월)', 'EST. NET PAY');
    txt(ctx, '월 ' + YK.fmtWonToMan(r.annual.netMonthly), ML, y3 + 116, { size: 88, weight: 700, mono: true });
    txt(ctx, '연 ' + YK.fmtWonToMan(r.annual.netAnnual), W - MR, y3 + 116, { size: 36, weight: 600, mono: true, align: 'right', color: SOFT });
    var e = r.annual.social.employee;
    var deduct = [
      { label: '국민연금 4.75%', value: '−' + YK.fmtWonToMan(e.pension) },
      { label: '건강보험 3.595%', value: '−' + YK.fmtWonToMan(e.health) },
      { label: '장기요양 (건보×13.14%)', value: '−' + YK.fmtWonToMan(e.ltc) },
      { label: '고용보험 0.9%', value: '−' + YK.fmtWonToMan(e.unemployment) },
      { label: '소득세 (추정)', value: '−' + YK.fmtWonToMan(r.annual.incomeTax) },
      { label: '지방소득세 (10%)', value: '−' + YK.fmtWonToMan(r.annual.localTax) }
    ];
    var y4 = y3 + 170;
    rowsBlock(ctx, y4, deduct, { gap: 38, size: 25 });
    line(ctx, H - 190, true);

    // footer
    txt(ctx, r.region.name + ' 평균 대비 ' + YK.fmtPct(r.regionDeltaPct) + ' · ' + r.jobGroup.name + ' 평균 대비 ' + jobDeltaText(r), ML, H - 146, { size: 24, color: SOFT });
    txt(ctx, '출처: 국세청 국세통계연보 2025(2024년 귀속) · 고용노동부 고용형태별근로실태조사 2025.6', ML, H - 108, { size: 19, color: MUTED });
    txt(ctx, '임금직업포털 직급별 임금정보(2024년 기준 추정) · 2026년 요율', ML, H - 78, { size: 19, color: MUTED });
    txt(ctx, '참고용 추정치이며 정확한 세액·반환액은 국세청·고용노동부·노무사/세무사 확인 필요', ML, H - 46, { size: 19, color: MUTED });
  }

  function jobDeltaText(r) {
    var rows = r.jobGroup.rows;
    if (r.jobGroup.key === 'law') {
      return rows[0] ? YK.fmtPct(r.grossMan / rows[0].annualMan * 100 - 100) + ' (' + rows[0].name + ')' : '—';
    }
    return rows[0] ? YK.fmtPct(r.grossMan / rows[0].annualMan * 100 - 100) : '—';
  }

  function drawSigning(ctx, s) {
    base(ctx, '사이닝보너스 세금·실수령', '2026년 귀속 · 2026년 요율 기준 추정');
    var y = 340;
    kicker(ctx, y, '사이닝보너스', 'SIGNING BONUS');
    txt(ctx, YK.fmtMan(s.input.bonusMan, { decimals: 0 }), ML, 470, { size: 116, weight: 700, mono: true });
    txt(ctx, '기존 연봉 ' + YK.fmtMan(s.input.salaryMan, { decimals: 0 }) + '에 합산', ML, 520, { size: 28, color: SOFT });
    // marginal compare
    var boxY = 570;
    ctx.save();
    ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(ML, boxY, 420, 190);
    ctx.fillStyle = INK; ctx.fillRect(ML + 450, boxY, 486, 190);
    ctx.restore();
    txt(ctx, '기존 한계세율', ML + 26, boxY + 46, { size: 25, color: MUTED });
    txt(ctx, YK.fmtRate(s.baseMarginal.rate), ML + 26, boxY + 138, { size: 82, weight: 700, mono: true });
    txt(ctx, '합산 후 한계세율', ML + 476, boxY + 46, { size: 25, color: '#cfcbc2' });
    txt(ctx, YK.fmtRate(s.newMarginal.rate), ML + 476, boxY + 138, { size: 82, weight: 700, mono: true, color: PAPER });
    txt(ctx, '(소득세 과세표준 구간 기준)', ML, boxY + 232, { size: 22, color: MUTED });

    line(ctx, 860, true);
    kicker(ctx, 920, '내야 할 세금과 실수령', 'BREAKDOWN');
    var rows = [
      { label: '사이닝보너스 (세전)', value: YK.fmtWonToMan(s.bonusWon) },
      { label: '추가 소득세', value: '−' + YK.fmtWonToMan(s.delta.incomeTax) },
      { label: '추가 지방소득세 (10%)', value: '−' + YK.fmtWonToMan(s.delta.localTax) },
      { label: '4대보험 추가 (근로자)', value: '−' + YK.fmtWonToMan(s.delta.social) },
      { label: '예상 실수령액', value: YK.fmtWonToMan(s.net), strong: true },
      { label: '실효 공제율', value: (s.effectiveDeductionRate * 100).toFixed(1) + '%', strong: true }
    ];
    var yy = rowsBlock(ctx, 980, rows, { gap: 56, size: 29 });
    line(ctx, yy + 10, true);

    // split tip
    txt(ctx, '한 해에 몰아 받을 때 vs 2년에 나눠 받을 때 (같은 연봉 가정)', ML, yy + 70, { size: 25, weight: 700 });
    txt(ctx, '추가 소득세+지방소득세  ' + YK.fmtWonToMan(s.delta.incomeTax + s.delta.localTax) + '  →  ' + YK.fmtWonToMan(s.splitTwoYearTax), ML, yy + 116, { size: 27, mono: true, weight: 600 });
    txt(ctx, '* 지급 시 원천징수는 간이세액표 기준이라 연말정산에서 정산돼요.', ML, yy + 164, { size: 22, color: MUTED });
    txt(ctx, '4대보험 추가: 국민연금 ' + YK.fmtWonToMan(s.delta.pension) + ' · 건강보험 ' + YK.fmtWonToMan(s.delta.health) + ' · 장기요양 ' + YK.fmtWonToMan(s.delta.ltc) + ' · 고용보험 ' + YK.fmtWonToMan(s.delta.unemployment), ML, yy + 226, { size: 22, color: SOFT });
    txt(ctx, '기존 연봉 소득세+지방소득세 ' + YK.fmtWonToMan(s.base.incomeTax + s.base.localTax) + ' → 합산 후 ' + YK.fmtWonToMan(s.withBonus.incomeTax + s.withBonus.localTax), ML, yy + 268, { size: 22, color: SOFT });
    txt(ctx, '과세표준 ' + YK.fmtWonToMan(s.base.taxBase) + ' → ' + YK.fmtWonToMan(s.withBonus.taxBase), ML, yy + 310, { size: 22, color: SOFT });

    line(ctx, H - 190, true);
    txt(ctx, '출처: 소득세법 §47·§55·§59(2026) · 4대사회보험 정보연계센터(2026) · 국민연금 고시(2026.7~2027.6)', ML, H - 140, { size: 19, color: MUTED });
    txt(ctx, '부양가족 ' + s.input.dependents + '명(본인 포함) 기준 · 국민연금 상한 659만원 적용', ML, H - 108, { size: 19, color: MUTED });
    txt(ctx, '참고용 추정치이며 정확한 세액·반환액은 국세청·고용노동부·노무사/세무사 확인 필요', ML, H - 56, { size: 19, color: MUTED });
  }

  function drawClawback(ctx, k) {
    base(ctx, '사이닝보너스 반환(클로백)', '2026.12.25 기준 추정');
    var y = 340;
    kicker(ctx, y, '예상 반환액', 'CLAWBACK ESTIMATE');
    txt(ctx, YK.fmtWonToMan(k.returnAmount), ML, 478, { size: 116, weight: 700, mono: true });
    txt(ctx, '받은 금액 ' + YK.fmtMan(k.input.amountMan, { decimals: 0 }) + ' · 의무 ' + k.input.requiredMonths + '개월 중 ' + k.input.actualMonths + '개월 근무', ML, 530, { size: 27, color: SOFT });
    txt(ctx, (k.input.method === 'full' ? '전액 반환' : '일할 계산') + ' · ' + (k.input.basis === 'net' ? '세후 실수령액 기준' : '세전 금액 기준'), ML, 570, { size: 27, color: SOFT });

    var boxY = 614;
    ctx.save(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(ML, boxY, CW, 168); ctx.restore();
    txt(ctx, '남은 의무 근무', ML + 26, boxY + 48, { size: 24, color: MUTED });
    txt(ctx, k.monthsLeft + '개월', ML + 26, boxY + 132, { size: 72, weight: 700, mono: true });
    txt(ctx, '반환 비율', ML + 520, boxY + 48, { size: 24, color: MUTED });
    txt(ctx, (k.ratio * 100).toFixed(1) + '%', ML + 520, boxY + 132, { size: 72, weight: 700, mono: true });

    line(ctx, 840, true);
    kicker(ctx, 900, '세금 정산 참고', 'TAX NOTE');
    var rows = [
      { label: '세후 실수령 추정', value: YK.fmtWonToMan(k.netReceived) },
      { label: '이 보너스로 더 낸 소득세+지방소득세 추정', value: YK.fmtWonToMan(k.taxPaid) },
      { label: '반환 후 경정청구 환급 추정', value: YK.fmtWonToMan(k.refundableTax), strong: true }
    ];
    var yy = rowsBlock(ctx, 964, rows, { gap: 56, size: 27 });
    line(ctx, yy + 14, true);

    txt(ctx, '꼭 챙길 것', ML, yy + 72, { size: 30, weight: 700 });
    var ck = [
      '반환 금액·산정 근거를 서면으로 확인받기',
      '회사에 원천징수영수증·지급명세서 수정 요청하기',
      '이미 낸 세금은 경정청구(5년)로 돌려받기',
      '반환한 해 소득 처리·수정신고 시점 확인하기',
      '상계·분쟁이 있으면 노무사/세무사에게 확인하기'
    ];
    for (var i = 0; i < ck.length; i++) txt(ctx, (i + 1) + '. ' + ck[i], ML, yy + 126 + i * 46, { size: 24, color: SOFT });

    line(ctx, H - 190, true);
    txt(ctx, '출처: 소득세법 §47·§55·§59(2026) · 국세기본법 §45의2(경정청구 5년) · 4대사회보험 정보연계센터(2026)', ML, H - 138, { size: 19, color: MUTED });
    txt(ctx, '지급 당시 연봉 ' + YK.fmtMan(k.input.salaryMan, { decimals: 0 }) + ' · 부양가족 ' + k.input.dependents + '명 기준 추정', ML, H - 104, { size: 19, color: MUTED });
    txt(ctx, '참고용 추정치이며 정확한 세액·반환액은 국세청·고용노동부·노무사/세무사 확인 필요', ML, H - 56, { size: 19, color: MUTED });
  }

  function draw(kind, result) {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var ctx = c.getContext('2d');
    if (kind === 'main') drawMain(ctx, result);
    else if (kind === 'signing') drawSigning(ctx, result);
    else if (kind === 'clawback') drawClawback(ctx, result);
    return c;
  }

  function download(canvas, filename) {
    return new Promise(function (resolve) {
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url; a.download = filename;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          resolve(true);
        }, 'image/png');
      } else {
        var a2 = document.createElement('a');
        a2.href = canvas.toDataURL('image/png'); a2.download = filename;
        a2.click(); resolve(true);
      }
    });
  }

  global.YKImage = { draw: draw, download: download, W: W, H: H };
})(typeof window !== 'undefined' ? window : globalThis);
