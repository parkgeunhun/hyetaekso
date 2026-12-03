# 혜택소 Hyetaekso

WordPress에 있던 휴대폰 견적·상담과 운영 관리 기능을 React로 옮기는 프로젝트입니다. 기존 WordPress 운영 파일과 별도로 개발합니다.

## 브랜치와 배포

서비스 소스와 Cloudflare Pages·Worker 배포 기준은 `develop/react-migration`입니다. 기능 변경은 이 브랜치로 PR을 올리고 GitHub Actions의 `verify`와 Cloudflare Pages 미리보기 검사가 통과한 뒤 병합합니다. 기본 브랜치 `main`은 통신사 수집 예약 워크플로를 실행하는 용도로 유지합니다.

## 로컬 실행

Node.js 24 이상과 pnpm 11.25.0을 사용합니다.

```sh
pnpm install --frozen-lockfile
pnpm run dev
```

브라우저에서 http://127.0.0.1:5173 을 엽니다. 개발 기본값은 이 프로젝트의 .local 폴더에 격리된 SQLite와 샘플 카탈로그입니다. 운영 MySQL 또는 WordPress를 읽거나 변경하지 않습니다. 샘플 상품은 견적을 체험할 수 있지만 접수할 수 없습니다. 로컬 상담 접수는 관리자에서 개인정보 안내를 등록하고 접수를 켜고, 실제 접수가 가능한 테스트 상품을 별도로 만든 뒤 확인합니다.

MySQL로 테스트하려면 테스트용 DB를 만들고 환경변수 DATABASE_URL을 설정한 후 pnpm run db:migrate를 실행합니다. pnpm run admin:set 명령은 ADMIN_USERNAME·ADMIN_PASSWORD를 환경변수에서 읽습니다. 값은 로컬 셸 또는 비밀 관리 도구에서만 주입하세요. 동일한 이름으로 다시 실행하면 비밀번호를 재설정하고 기존 세션을 취소합니다. 관리자 화면은 /admin 입니다.

```sh
pnpm test
pnpm run build
# 선택: 브라우저 검사 (Windows의 Edge 또는 설치한 Chromium)
pnpm exec playwright install chromium
pnpm run test:browser
pnpm run worker:check
pnpm run lint
pnpm run format:check
pnpm run typecheck
```

수정한 파일만 정렬하려면 `pnpm run format 경로/파일.jsx`를 사용합니다.

CI는 앱 라우팅, 서비스 화면, 기본 스타일과 공유 견적·상담 모듈의 포맷을 검사합니다. 타입 검사는 `// @ts-check`를 붙인 파일부터 적용합니다. 휴대폰 목록, 상세 견적과 상담 데이터의 공통 타입은 `shared/quote.js`와 `shared/consultation.js`에 정의합니다.

LEGACY_PHP 환경변수에 PHP 실행 파일을 지정하면 PHP 기준식과 JavaScript 결과를 비교합니다. MYSQL_TEST_URL은 자동 검증 전용 빈 DB에만 지정하세요. 자동 검증은 이 URL로 연결한 테스트 데이터를 변경합니다.

## 가격 및 고객 관리

관리자에서 **휴대폰 관리 → 지원금 갱신 → 지금 갱신**을 누르면 연결된 가격 조건을 즉시 조회합니다. 매일 한국시간 10시 15분에 GitHub Actions가 통신사별 요금제와 등록 상품의 공통지원금을 조회합니다. 13시에는 당일 완료하지 못한 통신사만 재시도합니다. 최근 갱신 기록에서 통신사별 결과와 실패 사유를 확인할 수 있습니다. 수동 지원금은 유효 기간 동안 우선하며 엑셀 보정도 가능합니다. 미리보기에는 PC의 사설 API와 터널 연결이 필요합니다. [배포 및 수집 설정](docs/deploy.md)

**휴대폰 관리 → 가격 조건**에서 고객 견적에 적용할 추가 지원금을 수정합니다. 기존 거래처별 판매 이익 기록은 관리자 전용 경로 `/admin/dealer-policies`에서 확인할 수 있습니다. 차량·렌탈의 기존 모델을 가져오면 초안으로 저장되며, 담당자가 공개한 항목을 고객이 볼 수 있습니다.

**휴대폰 관리 → 진열·통계·이력 → 홈 추천 휴대폰**에서 한정 혜택과 추천 상품을 지정합니다. **직원 업무 → 통합 받은함**에서는 최근 상담과 승인 대기 게시물을 볼 수 있습니다. **상품별 상담 통계**에는 한국시간 기준 상세 조회, 조건 선택 시작, 실제 접수 건수가 표시됩니다. 조회와 선택 집계는 이 기능을 적용한 날부터 시작합니다.

회원은 **내 계정**에서 본인 신청서와 PDF를 확인합니다. 회원과 상담 휴지통은 **고객 관리**, 업무 메모는 **직원 업무**, 발송 기록은 **사이트 설정 → 이메일 관리**에서 확인합니다. 이메일 확인이나 복구를 쓰려면 SMTP 발신 설정이 필요합니다. 서버 환경에서 `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` 및 필요한 인증 정보를 지정하거나, `SMTP_CONFIG_KEY`에 32바이트 무작위 키를 64자리 16진수로 설정한 뒤 관리자에서 저장합니다. 관리자의 최초 복구 주소를 별도로 설정할 때는 `ADMIN_RECOVERY_EMAIL`을 사용합니다.

기존 MySQL에 이 버전을 적용하는 경우 DB 백업 후 **같은 버전의 API를 실행하기 전에** `pnpm run db:migrate`를 실행하세요. 기존 관리자 비밀번호는 그대로 사용할 수 있습니다. 기능 브랜치를 로컬에서 시험할 때는 위의 기본 SQLite 구성을 사용할 수 있습니다.

- [이전 설계와 기존 기능 목록](docs/migration.md)
- [배포와 테스트 환경 분리](docs/deploy.md)
- [API 및 DB 구조](docs/api.md)
- [WordPress 데이터 이전](docs/data-import.md)
- [디자인 자산](docs/assets.md)
- [구현 및 검증 상태](docs/status.md)
