# 배포 및 검증

## 데이터베이스와 API

1. 격리된 스테이징 MySQL DB 및 접속 계정을 생성합니다. DB 이름, 계정, 데이터 및 백업을 운영과 분리합니다.
2. DATABASE_URL을 관리 환경에만 넣고 npm run db:migrate를 실행합니다. 초기 관리자 설정은 npm run admin:set으로 진행합니다. 예제 환경변수의 빈 값을 실제 저장소 파일에 채우지 않습니다.
3. Cloudflare Hyperdrive로 스테이징 MySQL을 연결합니다. backend/wrangler.jsonc의 예제 설정을 바탕으로 Hyperdrive 바인딩 HYPERDRIVE를 추가하고 스테이징 Worker를 별도 이름으로 배포합니다. 기존 R2 업로드를 계속 조회해야 하는 환경에서는 기존 MEDIA 바인딩도 유지합니다. 새 업로드는 MySQL에 저장됩니다. Worker를 공개 인터넷에서 직접 열 수 없도록 workers.dev와 previews 사용 여부를 확인하고 Pages Service Binding으로만 연결합니다.
4. APP_ORIGIN에 지정된 미리보기 HTTPS 도메인을 설정합니다. 상담 접수, 관리 로그인, 엑셀 적용은 출처 검증을 거칩니다. 운영 Hyperdrive의 보존 기간 정리는 Worker cron에서 실행합니다.

[Cloudflare Hyperdrive MySQL 예제](https://developers.cloudflare.com/hyperdrive/examples/connect-to-mysql/) · [Pages 미리보기 접근 제한](https://developers.cloudflare.com/pages/configuration/preview-deployments/)

### 현재 PC의 MySQL을 쓰는 미리보기

미리보기 Worker의 `HYETAEKSO_LOCAL_API`는 기존 Cloudflare Tunnel을 통해 이 PC의 `127.0.0.1:8789`에 있는 HTTP VPC 서비스만 호출합니다. 방문자는 관리자 로그인 없이 공개 휴대폰 목록·상세·색상·요금제·견적, 공개 배너와 게시물을 조회하고 상담을 접수할 수 있습니다. 공개 상품·배너·게시물·화면 설정에 사용 중인 사진과 영상도 방문자에게 제공됩니다. 관리자 기능, 상담 개인정보, 비공개 상품과 미사용 업로드는 공개하지 않습니다. Pages 대표 주소에서 이메일 인증을 제외하는 경우에도 배포별 주소의 Cloudflare Access 정책은 유지합니다. Worker에 MySQL 암호를 저장할 필요가 없습니다.

PC 재시작 후에는 혜택소 프로젝트 폴더에서 `node --env-file=.env scripts/private-preview-api.mjs`를 실행하고 Cloudflare Tunnel 및 MySQL이 실행 중인지 확인합니다. `.env`에는 기존 로컬 MySQL 연결을 사용합니다. PC가 잠자기 상태이거나 세 프로세스 중 하나가 멈추면 API와 예약 갱신을 사용할 수 없습니다.

### 통신사별 요금제와 지원금 예약 갱신

1. 기존 DB를 백업하고 `pnpm run db:migrate`로 `014-carrier-collection.sql`을 적용합니다. 같은 버전의 사설 API와 Worker를 배포합니다.
2. 기본 브랜치 `main`의 `.github/workflows/carrier-sync.yml`이 `develop/react-migration`에서 수집 코드를 체크아웃합니다. Actions의 `contents: read`, `id-token: write`와 정식 HTTPS 주소(Worker의 `APP_ORIGIN` 또는 사설 API의 `PREVIEW_APP_ORIGIN`)가 필요합니다. 백엔드는 `POST /api/carrier-sync` 본문의 `client_assertion`에 담긴 GitHub OIDC 서명을 DB 연결 전에 검증합니다. 별도 동기화 토큰이나 DB 비밀번호를 GitHub에 등록할 필요가 없습니다.
3. 매일 한국시간 10시 15분, 13시에 실행합니다. 기본 브랜치에서 예약 파일을 처음 설치하거나 수정해도 한 번 실행해 연결을 검증합니다. 각 통신사는 DB의 한국 날짜별 성공 기록을 확인합니다. 오전에 실패했거나 기록을 남기지 못한 통신사가 오후에 재시도합니다. GitHub 예약 시작은 실행 대기열에 따라 늦어질 수 있습니다.
4. 5G·LTE의 통합 요금제는 두 망을 함께 표시합니다. 공식 단말·용량·가입유형·요금제 연결을 확인한 가격만 갱신합니다. 스마트초이스의 부가세 포함 월정액을 사용하고 판매점 추가금과 통신사 공통지원금을 구분합니다. 필수 자료 누락, 공식 출고가 불일치, 직전 정상 요금제 또는 지원금 건수의 50% 이상 감소 시 해당 통신사의 트랜잭션을 취소합니다.
5. 관리자 **휴대폰 관리 → 지원금 갱신**에서 최근 실행 기록을 확인합니다. API 자체가 응답하지 못하면 GitHub Actions 실행 기록에 남습니다. 엑셀과 수동 지원금은 기존 메뉴에서 보정할 수 있습니다. `node scripts/collect-carrier.mjs KT --dry-run`은 DB 저장 없이 공개 요금제 목록을 검사합니다.

이 구성에서 API 소스를 변경했으면 PC의 API 프로세스도 재시작해야 합니다. Pages나 Worker만 배포하면 실행 중인 PC 서버에는 변경이 반영되지 않습니다. 검증은 관리자와 쿠키를 공유하지 않는 새 브라우저에서 상품 상세·사진·견적·상담 접수까지 진행하고, 별도로 관리자 API의 비로그인 차단을 확인합니다.

지원금 갱신 화면에서 준비된 가격 조건 수를 확인합니다. 공개 조회용 단말 매핑과 외부 요금제 코드를 입력한 조건만 공식 조회를 시도합니다. 별도 JSON 피드를 쓰는 환경은 이 PC의 `.env`에 `SUPPORT_FEED_URL`을 설정하고 사설 API를 재시작합니다.

관리자 → 통신 → 지원금 갱신의 **공식 상품 연결**에서 통신사·통신망·제조사, 실제 휴대폰과 요금제를 선택할 수 있습니다. 조회한 출고가·월정액·가입 유형별 지원금을 확인한 후 연결하면 필요한 요금제와 가격 조건을 함께 저장합니다. 새 휴대폰은 비공개이며 사진·설명을 채워 공개해야 고객 목록에 나옵니다. 같은 이름의 기존 실제 상품에도 연결할 수 있고, 출고가나 기존 연결이 다르면 덮어쓰지 않습니다. 전시 예시와 상담 마감 상품은 예약 갱신에서 제외합니다.

공개 조회에 해당 조합의 자료가 없으면 0원으로 등록하지 않습니다. 다른 요금제를 선택하거나 수동 지원금을 입력해야 합니다. 유효한 수동 지원금은 자동 조회보다 우선하며, 조회 실패 시 기존 유효 자료를 보존합니다. 실행 기록에서 미반영된 휴대폰·용량·요금제와 사유를 확인할 수 있습니다. 이 기록은 `005-support-sync-details.sql`을 적용한 DB에 저장됩니다.

### 사진과 동영상 이전

업로드 파일은 `media_files`와 `media_chunks`에 저장됩니다. 서버를 옮길 때 `mysqldump --hex-blob`으로 두 테이블을 포함한 전체 MySQL DB를 내보내고 복원하면 `/api/media/…` 주소가 그대로 동작합니다. 코드에 포함된 기본 이미지는 새 서버에 앱을 배포하면 함께 제공됩니다. 외부 URL로 등록한 사진은 해당 URL에서 불러옵니다.

파일 저장 폴더를 사용한 이전 설치에서는 배포 전에 기존 DB 연결로 `node --env-file=.env scripts/import-local-media.mjs`를 실행합니다. 이전에 별도 폴더를 썼다면 명령 뒤에 해당 경로를 전달합니다. 이미 이전한 파일은 내용이 같은지 확인하며, 참조 중인데 파일이 없는 경우 결과의 `missing`에 표시됩니다.

## Cloudflare Pages

1. Cloudflare Access에서 테스트 담당자만 접속 가능한 인증 정책을 **먼저** 만듭니다. 스테이징 프로젝트의 기본 pages.dev 주소, 배포별 주소, 브랜치 별칭과 커스텀 도메인 모두를 별도 세션에서 점검합니다. 익명 접속이 가능한 별칭이 있으면 데이터나 인증 정보가 들어가는 스테이징을 열지 마세요.
2. 스테이징 Pages 프로젝트에 GitHub hyetaekso를 연결합니다. 루트에서 npm run build를 실행하고 결과 디렉터리를 frontend/dist로 지정합니다. Node 버전은 24로 지정합니다. 프로젝트 루트의 functions가 Pages Functions로 배포됩니다. CLI로 설정할 경우 scripts/stage-pages.mjs가 이 구조를 만듭니다.
3. Pages 프로젝트에 Service Binding HYETAEKSO_API를 추가해 스테이징 Worker에 연결합니다. 브라우저 요청은 동일한 도메인의 /api/*로 보내고, Worker 주소를 프론트엔드에 넣지 않습니다.
4. 운영 브랜치나 운영 도메인은 연결하지 않습니다. 개발 브랜치에 커밋할 때만 검증 URL을 갱신하고 PR에 결과를 기록합니다.

## 기기 확인

- iPad Safari에서 인증 전 접속 차단과 인증 후 접속을 확인합니다.
- 가로·세로 화면에서 메뉴, 캐러셀, 견적의 요금제 목록, 상담 폼과 관리자 사이드바를 확인합니다.
- 휴대폰 조건을 하나씩 변경하고 이전 선택 유지, 월 납부액 변화, 첨부 색상 이미지의 변경을 확인합니다.
- 테스트 전용 상담을 보내 신청번호, 관리자 상세, 상태 변경 및 조회를 확인합니다. 테스트 환경에서 실제 고객 데이터를 사용하지 않습니다.
- 첨부 파일이나 영상이 포함된 배너는 재생 및 넘김 토글을 기기에서 확인합니다.
