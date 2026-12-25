# youngkkl — 내 연봉 영끌 영수증

국세청·고용노동부 공식 통계만으로 내 연봉의 위치와 진짜 총보상, 예상 실수령액을 영수증 한 장으로 보여주는 정적 웹앱.

- `/` — 내 연봉 영끌 영수증 (총급여 상위 % · 영끌 총보상 · 예상 실수령 · 권역/직군/사분위 비교 · 1080×1920 영수증 PNG)
- `/signing-bonus/` — 사이닝보너스 세금·실수령 계산기 (한계세율 변화, 추가 소득세·지방소득세·4대보험, 실수령, 2년 분산 비교)
- `/signing-bonus-clawback/` — 사이닝보너스 중도퇴사 반환 계산기 (예상 반환액, 세금 정산·경정청구 체크리스트)

## 데이터 (100% 공공 통계)

| 항목 | 출처 | 기준 |
| --- | --- | --- |
| 전국 상위 % | 국세청 「근로소득 백분위(천분위) 자료」(공공데이터포털 15082063) · 국세통계연보 4-2-4 | 2024년 귀속(2025년 신고), 21,078,535명 |
| 시도 평균 | 국세청 국세통계연보 4-2-11(주소지) · 4-2-14(시군구 원천징수지 파생) | 2024년 귀속 |
| 직군 평균 | 고용노동부 「고용형태별근로실태조사」 2025년판 | 2025년 6월, 상용근로자 5인 이상 |
| 직군×직급 사분위 | 고용노동부 임금직업포털 워크피디아(직급별 임금정보) | 2024년 기준 추정, 상용근로자 100인 이상 전일제, 표본 60명 이상 |
| 산업별 정액급여 중위수 | 고용노동부 「고용형태별근로실태조사」 2025년판 p.62~75 | 2025년 6월 |
| 4대보험·소득세 | 4대사회보험 정보연계센터 · 국민건강보험공단 · 소득세법 §47/§55/§59 | 2026년 |

**규칙**
- 순위 비교는 총급여(원천징수영수증의 급여, 비과세 제외)로만 한다. 영끌 총보상·실수령은 순위에 쓰지 않는다.
- 국세청은 지역·직군별 분포를 공개하지 않는다 → `서울 상위 x%`, `IT 상위 x%` 같은 표현은 만들지 않고 `평균 대비 ±%`만 표기.
- 추정치에는 `약`/`추정`, 출처, 기준연도를 붙인다.
- 외부 민간 데이터(잡플래닛·원티드·블라인드 등)는 사용하지 않는다. 세무사 상담 알선·유료 매칭 없음.

## 구조

```
index.html                    메인
signing-bonus/index.html      사이닝보너스
signing-bonus-clawback/index.html  클로백
assets/styles.css             모노 영수증 스타일
assets/data.js / data.json    공공 통계 (tools/build_data.py로 생성)
assets/calc.js                계산 코어 (window.YK)
assets/receipt-image.js       1080×1920 Canvas PNG
assets/app.js                 페이지별 UI
tools/build_data.py           원자료 → data.js/json 생성
tools/make_og.py              assets/og.png 생성
tests/test_calc.py            Python 단위 테스트 (31)
tests/run_browser_checks.py   Playwright 검증 (390/1440 캡처, 넘침·콘솔·다운로드·JS↔Python 대조)
sitemap.xml · robots.txt · .nojekyll
```

## 로컬 검증

```bash
python3 tests/test_calc.py
LD_LIBRARY_PATH=/workspace/.local/syslibs/usr/lib/x86_64-linux-gnu python3 tests/run_browser_checks.py
```

원자료(`work/youngkkl-raw/`)에서 데이터를 다시 만들려면: `python3 tools/build_data.py`

## 배포 (GitHub Pages)

`fearofdata/youngkkl` (public) 저장소를 만든 뒤:

```bash
bash tools/deploy.sh
```

→ https://fearofdata.github.io/youngkkl/ (main 브랜치 루트, `.nojekyll` 포함)

## 면책

참고용 추정치이며 정확한 세액·반환액은 국세청·고용노동부·노무사/세무사 확인 필요
