# AI Health Check

고등학교 학술제용 한국어 신체 기능 측정 앱입니다. 의료기관의 건강검진을 대체하지 않습니다. React, TypeScript, Vite, Tailwind CSS, Recharts와 브라우저 내장 API를 사용합니다.

## 실행

Node.js 24와 pnpm 11이 필요합니다.

```bash
npm install --global pnpm@11.25.0
pnpm install --frozen-lockfile
pnpm dev
```

Vite 출력의 localhost 주소를 여세요. 스마트폰에서 카메라를 쓰려면 GitHub Pages처럼 HTTPS가 제공되는 주소에 접속하세요. 컴퓨터의 일반 HTTP LAN 주소에는 카메라, Web Crypto 등 보안 컨텍스트가 필요한 기능이 제한될 수 있습니다.

```bash
pnpm test
pnpm build
pnpm preview
```

## GitHub Pages 배포

1. 이 폴더의 내용을 GitHub 저장소 **루트**에 두세요. `.github/workflows/pages.yml`도 포함합니다.
2. 저장소의 Settings → Pages → Build and deployment → Source에서 GitHub Actions를 선택합니다.
3. 기본 브랜치에 푸시하거나 Actions에서 워크플로를 실행합니다. 설치와 단위 테스트, 타입 검사, Vite 빌드를 통과하면 `dist/`가 배포됩니다.
4. Actions의 `github-pages` 환경 URL에서 접속합니다. Vite 상대 base와 해시 라우팅을 사용하므로 프로젝트 하위 경로와 메뉴 새로고침을 지원합니다.

[GitHub Pages 공식 워크플로 안내](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 사용 흐름

- 참가자 · 저장 방식 확인 및 동의 → 선택 설문 → 원하는 검사 → 개인 결과 및 파일 내보내기.
- 연구자 · 제출에 동의한 파일만 확보 → 연구자 화면에서 JSON 또는 앱 형식 CSV 가져오기 → 변수와 설문 집단 선택 → 분석 파일 저장.
- 실측 자료와 데모 자료는 섞이지 않습니다. 개인 검사는 시범·연습에서 생성된 값을 저장하지 않습니다. 관측 실패는 원인과 상태를 기록하며 누락을 다른 숫자로 채우지 않습니다.
- PDF는 브라우저 인쇄 대화상자에서 PDF 저장을 선택합니다. iOS에서는 브라우저나 OS 공유·인쇄 UI를 사용합니다.
- 역할별 모드가 로컬 UI에 있으며 별도 계정이나 연구자 인증 서버는 없습니다. 같은 브라우저 프로필을 공유하면 그 프로필의 검사 기록에 접근할 수 있습니다.
- 동일 브라우저에서 반복 검사를 수행하면 같은 ID에 시도가 추가됩니다. 여러 브라우저나 서로 다른 기기는 별도의 ID를 부여합니다.

## 구조와 검증 범위

- `src/sensory.tsx` · PPG, 순음, 색 구별
- `src/motor.tsx`, `src/cognition.tsx` · 포인터 과제, 반응·기억·주의·인지 부하·협응
- `src/research.tsx` · 데이터 가져오기, 기술통계, 회귀, 군집화, 보안 실험
- `src/data.ts`, `src/math.ts` · 저장·파일 인터페이스와 순수 계산
- `tests/core.test.ts` · 합성 신호, 통계, 누락값, 가져오기, 암호화 무결성 검증

iOS Safari 16.4 이상과 Android Chrome의 브라우저 API를 대상으로 합니다. 물리적 카메라, 플래시, 터치, 이어폰 품질과 비교 장비가 필요한 정확도 및 실기기 검증 범위는 별도입니다.

- [검사 원리 및 한계](docs/measurement.md)
- [데이터 구조 및 보안](docs/data-security.md)
