# ICH Research DataBoard (한국어)

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.23121468.svg)](https://doi.org/10.5281/zenodo.23121468)

> 영문 [`README.md`](./README.md)가 기준 문서입니다. 이 한국어판은 내용이 늦게 반영될 수 있습니다.

브라우저 단독 실행(MVP) 연구 데이터 거버넌스 인터랙티브 프로토타입입니다. 빌드 도구나 서버 없이 `src/index.html`을 열면 바로 동작합니다. 江西省 非遗(무형문화유산) 시각 데이터의 수집·권리·훈련/평가 분할·지식그래프(KG)·AI 생성 실험을 하나의 워크플로로 연결하는 것이 목표입니다.

**계획된 데이터와 실제 데이터의 구분:** 실제 파일이 저장되어 검증에 쓰인 데이터셋은 두 개뿐입니다. Cooper Hewitt 박물관의 일본 직물 3점을 찍은 CC0 사진 8장(`PUB-CHNDM-HEMP-JP-009`)과 江西 夏布绣 지식그래프 트리플 32건(`JXICH-XBEMB-KG-P12`, CC BY 4.0)입니다. 江西 夏布 이미지 컬렉션(`JXICH-XB-001`)은 계획 단계이며 이미지도 기록도 아직 수집되지 않았고, Rights Gate가 차단하는 메타데이터 구조로만 들어 있습니다.

## 실행 방법

```text
src/index.html 을 브라우저로 열기
```

또는 `npm run serve`(src/server.mjs)로 열어도 됩니다. 이 문서의 `data/...` 경로는 모두 `src/` 기준입니다. 외부 의존성·빌드 단계가 없습니다.

## 현재 화면 구성 (5개 탭)

| 탭 | 목적 |
|---|---|
| 总览 (Overview) | 접속 시 첫 화면. KPI 카드로 활성 데이터셋·Rights Gate 차단·연구 보드·평가셋 잠금·생성 실험·Audit Chain 상태를 한눈에 보여주고, 카드 클릭 시 해당 작업 화면으로 이동 |
| 数据集 (Dataset) | manifest 기반 데이터셋 목록, 신규 등록 폼, 아카이브/복원 |
| 数据板 (Board) | 개인 연구 보드, train/eval/holdout split 관리, 2D/2.5D/3D 프리뷰, 복용층(reuse layer) 전환 |
| 生成实验室 (Generation Lab) | Rights Gate·복용층·KG를 반영한 프롬프트 생성, text-to-image/image-to-image 실험 기록(감사 가능한 manifest로 저장) |
| 治理验证 (Governance) | Rights Gate, Validation Evidence, KG Provenance, Ontology, Audit Hash-chain |

**UI 언어**: 기본은 영어이며, 상단의 `中文` / `English` 버튼으로 중국어와 전환합니다. 선택한 언어는 브라우저별로 기억되며(연구 상태·감사 로그·내보내기 패키지에는 포함되지 않음), 화면 문구는 `i18n.js`의 사전에서 관리합니다. 데이터셋 이름·분석·범주 등 `data/*.json`의 연구 데이터는 기록된 원문 그대로 표시됩니다. `test/i18n.test.js`가 사용 중인 모든 키에 영어·중국어 문구가 있는지 검사합니다.

## 데이터 모델

`data/*.json`이 유일한 원천(Single Source of Truth)입니다. 앱이 실제로 로드하는 `data/manifest_bundle.js`는 **더 이상 손으로 수정하지 않습니다** — file:// 환경에서 `fetch()`로 로컬 JSON을 읽을 수 없어(CORS) 같은 내용을 인라인 `<script>`로 넣어야 하기 때문에 존재하는 자동 생성 파일입니다. JSON을 고치면 다음을 실행해 재생성하세요.

```text
npm run rehash        # SHA-256 재계산(checksum_manifest.json) 후 data/manifest_bundle.js 재생성
npm run verify        # 등록된 해시가 실제 파일 바이트와 일치하는지 재확인
npm run check:bundle  # manifest_bundle.js가 data/*.json과 일치하는지 확인(타임스탬프 무시)
npm test              # 단위 테스트 + 위 무결성 검사 전체 실행
```

줄바꿈은 `.gitattributes`로 고정되어 있습니다(텍스트 LF, `data/kg_sources/`·`data/public_dataset_sources/`는 원본 바이트 그대로). 그래서 Windows·macOS·Linux 어디서 checkout해도 등록된 SHA-256이 유지됩니다.

`data/manifest_bundle.js` 파일 첫 줄에 `AUTO-GENERATED FILE. DO NOT EDIT DIRECTLY.`가 명시되어 있습니다.

- `dataset_manifest.json` / `.schema.json` — 데이터셋 레코드
- `rights_manifest.json` — Rights Gate 상태(permission_scope, portrait/consent 상태 등)
- `evidence_manifest.json` — 권리 증거 파일 메타데이터
- `split_manifest.json`, `sample_manifest.json` — train/eval/holdout 분할 및 표본 단위 누출(leakage) 검사
- `checksum_manifest.json` — 핵심 manifest/schema/evidence-source 파일 20건의 SHA-256 레지스트리(`scripts/hash_files.mjs`가 실제 파일 바이트에서 재계산해 생성)
- `kg_claims.json` — 지식그래프 claim (40건: pilot 2건 + 공개 데이터셋 3건 + **JXICH-XBEMB-KG-P12 32건** + **PUB-CHNDM-HEMP-JP-009 3건**)
- `public_dataset_registry.json` — 공개 데이터셋(DTD, Fashionpedia, DeepFashion, DeepFashion2) 메타데이터 커넥터 + 한국 복식·직물 비교 사례 4건(의친왕가 복식, 한산모시짜기, 나주의 샛골나이, 명주짜기 — 국가유산청, 인용 전용·이미지 미포함) + **Cooper Hewitt CC0 麻织物/型纸 1건(이미지 실제 반입, 아래 참고)** — 이 파일은 문서/연구 참조용이며 `app.js`에서 실제로 로드하지 않음
- `data/kg_sources/xiabu_embroidery_p12_source_linked_triples_32.csv` — **실제로 검증된 증거 파일** (아래 참고)
- `data/public_dataset_sources/chndm_hemp_textile_jp/*.jpg` (8건) — **실제로 검증된 증거 이미지 파일** (아래 참고)

## 검증·감사 메커니즘

- **Audit hash-chain**: 모든 상태 변경이 `sequence`/`previous_hash`/`entry_hash`를 가진 append-only 로그로 기록됩니다. 해시는 표준 **SHA-256**(순수 JS 구현, `app.js`의 `sha256Hex`)이며, `test/validation.test.js`에서 Node 내장 `crypto` 모듈과 대조 검증합니다.
- **Rights Gate**: `evidence_role: "rights"`인 authentic 권리 파일(검증됨 + 실제 파일 존재)이 있어야 하고, research 범위가 권리 기록과 그 파일 양쪽에 있어야 함. publication·public_demo 범위가 허가되고 권리 파일이 그중 하나 이상을 포괄해야 통과(pass). 만료일이 지났거나 읽을 수 없는 값이면(누락·`pending`·잘못된 날짜) 차단(blocked). 동의서는 `consent_form_id`와 같은 ID이면서 `evidence_role: "consent"`인 authentic 증거 파일이 있어야 하며, ID가 비어 있으면 차단. 문화적 민감성이 정확히 `not_applicable`이나 `reviewed_no_restriction`이 아니면(`review_required` 포함) 최대 conditional이고 생성도 차단. `derivative`가 권리 기록과 authentic 권리 파일 양쪽에 없으면 이미지 조건부 생성과 원본 복제 재사용 레이어를 거부. `commercial`·초상·국외 이전 조건은 기록·표시만 하고 판정에 쓰지 않음. 화면의 권한 체크박스와 패키지 가져오기는 큐레이터가 기록한 blocked를 해제하지 못하며, 가져온 증거 기록은 번들 매니페스트에 같은 ID·다이제스트·데이터셋의 파일 기록이 있을 때만 파일 존재로 인정하며, 출판 범위는 `evidence_role: "rights"`인 권리 증거만 제공. 번들에 있는 데이터셋은 가져오기로 허가 범위를 좁힐 수만 있고 넓힐 수 없으며, 동의서·만료일·문화적 민감성 값은 번들 값이 유지됨. 데이터셋의 분할을 옮기면 그 표본 행도 함께 옮겨지고, 그 결과 train과 eval이 같은 객체·수집 사건·촬영 세션·중복 그룹을 공유하게 되면 이동이 거부되고 감사 로그에 기록됨. 표본 행이 이렇게 겹치는 패키지는 가져오기가 거부되며, 게이트가 차단한 데이터셋을 train이나 eval에 배정한 가져오기는 그 표본과 함께 holdout으로 옮겨짐. 문화적 민감성 `reviewed_no_restriction`은 그 검토 기록이 `evidence_role: "sensitivity_review"`인 authentic 파일을 가리킬 때만 인정됨(Cooper Hewitt 검토는 저자 본인의 큐레이터 검토이며 `sensitivity_review_20261004.md`에 저장). 표본이 이미 여러 분할에 걸친 데이터셋(공식 벤치마크 분할 등)은 화면에서 통째로 옮길 수 없고 `sample_manifest.json`에서 표본 단위로 고침. 동봉 데이터 리비전이 바뀌면 브라우저 편집과 감사 로그가 초기화되며(새 genesis 항목에 폐기된 체인의 마지막 일련번호와 해시를 기록하므로, 이전 로그를 보존하려면 업그레이드 전에 패키지를 내보냄), 화면에서 새로 등록한 데이터셋은 `rights_manifest.json`의 권리 기록을 채우기 전까지 차단.
- **Split Governance**: `object_id`/`event_id`/`capture_session_id`로 train/eval 누출을 검사하고, 평가셋은 잠글 수 있습니다.
- **자동화 테스트**: `test/validation.test.js` — `rightsGate`, `verifyAuditChain`(변조 탐지 포함), `validateSampleLeakage`, `validateSchema`, `validateChecksumRegistry`, `authenticEvidenceFor` 등 핵심 검증 로직을 실제 `app.js` 코드에 대해 실행합니다. `test/integrity.test.js`는 해시 레지스트리·번들 동기화·온톨로지 어휘 검사 스크립트를 실행해 실패 시 테스트를 실패시킵니다. 실행: `npm test` (Node 22 이상). GitHub Actions(`.github/workflows/ci.yml`)가 Ubuntu·Windows × Node 22·24에서 같은 테스트를 실행합니다.
- **온톨로지 레이어 (`data/ontology/`)**: `predicate_vocabulary.json`(30개 predicate의 class/domain/range 통제 어휘)와 `competency_questions.json`(8개 competency question)로 `kg_claims.json`을 검증합니다. `node scripts/validate_ontology.mjs`로 실행하며, predicate/역할/신뢰도 범위 위반을 탐지하고 각 claim의 `evidence_id`가 실제 `evidence_manifest.json` 항목으로 연결되는지(현재 40건 중 35건 연결, 5건은 비공식 label) 정직하게 보고합니다. **이것은 OWL/SHACL 추론기가 아니라 경량 어휘·제약 검사기입니다** — 파일 자체의 `note` 필드에도 이 범위 제한이 명시되어 있습니다.
- **Checksum 검증은 두 층으로 분리되어 있습니다.** `app.js`의 `validateChecksumRegistry()`는 UI에서 즉시 도는 **레지스트리 형식 검사**일 뿐입니다(모든 항목이 `sha256:<64 hex>` 형태이고 `pending`이 아닌지만 확인 — 파일 바이트를 다시 읽지 않습니다). 실제 바이트 무결성 검증은 `scripts/hash_files.mjs --verify`(Node `crypto`로 파일을 다시 읽어 재계산)가 담당하는 **감사 레이어**입니다. 두 층을 같은 것으로 서술하지 마세요.

- **큐레이터 안내** ([`docs/curator-guide.md`](./docs/curator-guide.md), 영문): 권리 파일이 충돌하거나 아직 pending일 때, 업데이트 뒤에도 철회한 권한을 닫아 두는 방법, 누출 경고를 읽는 방법, 패키지를 안전하게 내보내고 주고받는 방법. 견본 문서 두 건을 쓴 충돌 예시는 [`examples/conflicting_rights/`](./examples/conflicting_rights/)에 있습니다. 주의: 번들 데이터 리비전이 바뀌는 업데이트에서는 브라우저에서만 끈 권한이 이어지지 않으므로, manifest에 기록하거나 업데이트 전에 내보낸 패키지를 새 버전에서 가져와야 합니다.

## ✅ 새로 추가된 실데이터: JXICH-XBEMB-KG-P12 (夏布绣 지식그래프)

`data/kg_sources/xiabu_embroidery_p12_source_linked_triples_32.csv`는 **placeholder가 아닌 실제 파일**입니다. 저자 본인의 별도 원고 P12(MLIC-CAFD-KG)의 부속 데이터 패키지(v18.37)에서 release gate를 통과한 32건의 source-linked triple을 그대로 복사해왔습니다.

- 제3자 저작권 문제 없음(저자 본인 단독 원고 자료). 2026-10-03 단독 저자가 이 CSV를 **CC BY 4.0**으로 공개하기로 결정했으며, 이에 따라 `permission_scope`의 모든 항목이 `true`, `rights_gate: "pass"`입니다. 라이선스 고지는 [`data/kg_sources/LICENSE.md`](./src/data/kg_sources/LICENSE.md) 참고.
- `evidence_manifest.json`의 `SRC-XBEMB-KG-P12-TRIPLES32` 항목은 이 플랫폼에서 **처음으로 `source_file_present: true`이고 실제로 재계산해 검증한 sha256을 가진 evidence**입니다.
- 32건 중 26건은 원본 논문 기준 `release_ready`(→ `source_verified`)이고, 6건은 `review_flagged`(→ `expert_review_required`)로 구분되어 그대로 반영됩니다.
- 夏布刺绣(夏布绣)와 夏布织造를 별개의 공식 非遗 항목으로 명확히 구분하고 있어, 기존 `JXICH-XB-001` pilot 데이터셋이 둘을 뭉뚱그려 표현하던 부분을 보완합니다.

## ✅ 새로 추가된 실데이터 2: PUB-CHNDM-HEMP-JP-009 (Cooper Hewitt CC0 麻织物/型纸)

`data/public_dataset_sources/chndm_hemp_textile_jp/*.jpg`(8건)는 Smithsonian's Cooper Hewitt, National Design Museum 소장품 3건(1959-150-2, 1976-103-105 型紙 카타가미 2건 + 2001-2-1 말덮개용 麻織物 umakake 6장)에서 Smithsonian Open Access API로 `media_usage=CC0`를 직접 확인한 뒤 실제로 다운로드한 **placeholder가 아닌 실제 파일**입니다.

- 이 플랫폼에서 P12에 이어 **두 번째로 `source_file_present: true`이고 실제로 재계산해 검증한 sha256을 가진 evidence**입니다(evidence_manifest.json의 `SRC-CHNDM-*` 8건).
- CC0(공유 저작권 완전 포기)이므로 `permission_scope`(research/publication/public_demo/derivative/commercial) 전체를 `true`로 설정했고, Rights Gate가 실제로 **`pass`(증거 통과)** 를 반환하는 이 플랫폼 최초의 사례입니다 — placeholder가 아닌 진짜 "그린라이트" 데모.
- **중요한 한계**: 3건 모두 **일본** 소장품입니다. 江西夏布(중국 苎麻)·한산모시(한국)와 재료(麻/bast fiber)는 같은 계열이지만 지역·공예 전통은 다릅니다. `JXICH-XB-001`을 대체하지 않으며, "공정 인접(process-adjacent) 독립 비교 데이터셋"으로만 사용해야 합니다(`kg_claims.json`의 `CLM-CHNDM-003`이 `isNotIdenticalTo`로 이 구분을 명시적으로 기록).
- 실제 중국/한국 苎麻·모시 CC0 이미지는 이번 조사에서(Smithsonian API 169개 레코드, 18개 검색어 확인) 디지털화된 것을 찾지 못했습니다 — 억지로 대체하지 않고 정직하게 "없다"고 기록했습니다.

## ⚠️ 데이터 진위성에 대한 알림 (Known Limitations)

학술 자료로 인용하기 전에 반드시 확인하세요:

1. **`data/dataset_manifest.json`의 江西夏布 데이터셋(JXICH-XB-001)은 pilot/placeholder 데이터입니다.** checksum이 `sha256:pilot-placeholder-...` 형태로 명시되어 있으며 실제 이미지 해시가 아닙니다. 이 데이터셋의 이미지와 기록은 아직 한 건도 수집되지 않았습니다. 320 images + 42 records는 수집 목표이며, v1.0.10부터 `volume`은 `target: 320 images + 42 records (none collected yet)`, `collection_date`는 `planned-not-yet-collected`로 적습니다(`collection_date`에 날짜를 적는 것은 내용 파일이 저장된 데이터셋뿐입니다).
2. **`evidence_manifest.json`의 17건 중 5건은 `source_file_present: false`입니다.** 기관 승인서·전승인 동의서 PDF 등 실제 증거 파일은 이 저장소에 존재하지 않으며, 다이제스트는 계산되지 않았으며, 그중 `verified` 상태를 유지한 3건(게이트가 파일 없는 검토 기록을 어떻게 다루는지 보여 주기 위한 것)에는 `sha256:illustrative-not-computed` 표식을 넣었습니다. Rights Gate 로직 자체(권한 없으면 차단)는 정상 동작하지만, 이 5건에 대해서는 "검증된 증거"라는 표현을 실제 문서가 첨부되기 전까지 사용하면 안 됩니다. 나머지 12건(P12 `LICENSE.md`와 트리플 CSV 2건, Smithsonian Open Access API 기록·민감성 검토 기록과 `SRC-CHNDM-*` 이미지 10건)만 `source_file_present: true`이고 실제 파일에서 재계산한 sha256을 갖습니다.
3. **`sample_manifest.json`에는 이 데이터셋의 예시 표본 4건만 있습니다(파일 전체 16건 중 8건은 Cooper Hewitt 이미지).** 이 4건은 행 형식을 보여 주는 예시이며 수집된 표본이 아닙니다. `dataset_manifest.json`의 320 images + 42 records는 아직 수집되지 않은 목표이므로, leakage 검증은 이 예시 표본 범위에서만 의미가 있습니다.
4. **传承人(전승인) 동의는 `pending` 상태입니다.** `JXICH-XB-001`은 실제 증거 파일이 없어 Rights Gate가 연구 목적 이용까지 차단(`blocked`)하고 있으나, 논문·발표 자료에 해당 데이터를 포함하면 안 됩니다.
5. **2D/2.5D/3D 프리뷰는 실제 3D 재구성(photogrammetry/NeRF/mesh)이 아니라 CSS 목업입니다.** "3D 데이터화 구현됨"이라고 서술하지 말고 "schematic visualization preview"로 표기하세요.
6. **Generation Lab 결과물은 AI 생성 이미지이며 실물 유산 표본이 아닙니다.** UI에 "AI-GENERATED — NOT AN AUTHENTIC ARTIFACT" 배지를 항상 표시하고, 내보낸 manifest에도 `content_class: "ai_generated_not_authentic"` 필드가 포함됩니다.
7. **`server.mjs` 없이 열면 상태는 브라우저 `localStorage`에만 저장됩니다.** 캐시를 지우면 사라지므로 `Export package`(导出研究包)로 백업하세요. 선택 사항인 `npm run serve`(`src/server.mjs`)(http://127.0.0.1:8787)는 상태를 디스크에 저장하지만, 인증 없는 단일 사용자용 로컬 도구입니다(`docs/persistence-design.md` 참고).

## 다음 단계로 고려할 것 (실물 데이터/외부 계정이 필요한 항목)

- 실제 기관 승인서·전승인 동의서를 받아 `evidence_manifest.json`/`manifest_bundle.js`에 `source_file_present: true`로 갱신하고 실제 파일을 별도 비공개 저장소에 연결
- 夏布 pilot 수집(목표: 이미지 320장 + 기록 42건, 아직 수집 전)을 마친 뒤 전체 표본의 `sample_manifest.json` 완성 (현재는 4건 예시)
- ~~GitHub/Zenodo에 코드·데이터를 아카이브해 DOI 확보~~ 완료: v1.0.10 DOI [10.5281/zenodo.24885277](https://doi.org/10.5281/zenodo.24885277) (v1.0.9: [10.5281/zenodo.24880169](https://doi.org/10.5281/zenodo.24880169), v1.0.8: [10.5281/zenodo.24034239](https://doi.org/10.5281/zenodo.24034239), v1.0.7: [10.5281/zenodo.23135299](https://doi.org/10.5281/zenodo.23135299), v1.0.6: [10.5281/zenodo.23134086](https://doi.org/10.5281/zenodo.23134086), v1.0.5: [10.5281/zenodo.23133327](https://doi.org/10.5281/zenodo.23133327), v1.0.4: [10.5281/zenodo.23132657](https://doi.org/10.5281/zenodo.23132657), v1.0.3: [10.5281/zenodo.23132324](https://doi.org/10.5281/zenodo.23132324), v1.0.2: [10.5281/zenodo.23131690](https://doi.org/10.5281/zenodo.23131690), v1.0.1: [10.5281/zenodo.23121906](https://doi.org/10.5281/zenodo.23121906), v1.0.0: [10.5281/zenodo.23121469](https://doi.org/10.5281/zenodo.23121469))

## 라이선스 (License)

**코드와 데이터의 라이선스는 서로 다릅니다 — 저장소 전체에 단일 라이선스를 적용하지 않습니다.**

- **코드** (`src/` 안의 `index.html`, `app.js`, `i18n.js`, `styles.css`, `server.mjs`와 `scripts/`, `test/`): **MIT License**. 자세한 내용은 저장소 루트의 [`LICENSE.txt`](./LICENSE.txt) 파일을 참고하세요(저작권자: Yun Kyung Lee).
- **데이터** (`src/data/` 디렉터리 전체): MIT 라이선스가 **적용되지 않습니다.** 레코드별로 권리 상태가 다르므로 재사용/재배포 전 반드시 아래를 확인하세요.
  - 레코드 단위 권리 상태의 단일 원천은 [`data/rights_manifest.json`](./src/data/rights_manifest.json)(`permission_scope`, `rights_gate` 등)과 [`data/evidence_manifest.json`](./src/data/evidence_manifest.json)(증거 파일별 `source_file_present`, `verification_status`)입니다.
  - 이 저장소에서 **재배포가 실제로 허용된 데이터**는 두 가지입니다. 둘 다 `rights_manifest.json`에서 `rights_gate: "pass"`이고 `permission_scope`의 모든 항목이 `true`입니다.
    - `PUB-CHNDM-HEMP-JP-009`(Cooper Hewitt 麻織物/型紙 이미지, `data/public_dataset_sources/chndm_hemp_textile_jp/*.jpg`): **CC0**. 위 "✅ 새로 추가된 실데이터 2" 섹션 참고.
    - `JXICH-XBEMB-KG-P12`(夏布绣 지식그래프 32건, `data/kg_sources/xiabu_embroidery_p12_source_linked_triples_32.csv`): 저자 본인 단독 원고 P12의 부속 데이터, **CC BY 4.0**. [`data/kg_sources/LICENSE.md`](./src/data/kg_sources/LICENSE.md)와 위 "✅ 새로 추가된 실데이터" 섹션 참고.
  - `JXICH-XB-001`(江西夏布 pilot 데이터셋)을 포함한 나머지 대부분의 `data/`는 **placeholder/pilot 데이터**이며 실제 유산 표본을 대표하지 않습니다. 위 "⚠️ 데이터 진위성에 대한 알림 (Known Limitations)" 섹션, 특히 1번(placeholder checksum)과 2번(`evidence_manifest.json` 17건 중 5건이 `source_file_present: false`) 항목을 반드시 먼저 읽으세요.
  - **요약**: 실제 증거 문서가 첨부되고 `source_file_present: true`로 갱신되기 전까지, `data/`의 대부분은 "공개/재배포 가능한 오픈 데이터"가 아닙니다. Zenodo 아카이빙 등 공개 배포 전 체크리스트는 [`ARCHIVING.md`](./ARCHIVING.md)를 참고하세요.

8. **"진위(authentic)"는 파일이 저장되어 있고 변경되지 않았다는 기술적 의미일 뿐입니다.** 동의서가 진짜인지, 법적으로 유효한지, 공동체를 대표할 권한이 있는 사람이 서명했는지는 소프트웨어가 판단하지 않습니다.
9. **동의 철회·권한 변경:** 인터페이스에서 권한을 끄면 기록되고 다음 사용부터 적용되지만, 그 브라우저(또는 로컬 서버 state/)에만 남고 `src/data/*.json`에는 반영되지 않습니다. 모두에게 적용할 철회는 manifest를 직접 수정(권한 해제 또는 `rights_gate: "blocked"`, 철회 문서를 증거로 등록, 번들 재생성)해야 하며, 이는 해시체인이 아니라 저장소 이력에 남습니다. v1.0.8부터 manifest의 차단·권한 축소는 다음 로드 때 브라우저에 저장된 더 넓은 기록보다 우선합니다. authentic 권리 파일이 여러 개일 때는 모든 파일에 적힌 범위만 증거로 인정합니다(v1.0.9부터. 이전에는 범위의 합집합을 읽었습니다). 파일마다 범위가 다르면 "충돌"로 표시합니다. 권리 기록이 허용한 용도에서 충돌이 나면, research는 데이터셋을 차단하고 그 밖의 용도는 conditional에 묶어 두며, derivative가 충돌하면 Generation Lab이 실행을 거부합니다. 충돌은 Governance 화면(`rights_file_conflict`)에 양쪽 파일 이름과 함께 나타나고 검증 보고서에는 해당 데이터셋과 용도가 적히며, `evidence_manifest.json`에서 대체된 파일의 `verification_status`를 `blocked`로 바꾸거나 그 기록을 지우고 번들을 다시 만들면 풀립니다. 소프트웨어는 대체된 문서와 서로 보완하는 문서를 구별하지 못하므로, 여러 문서에 나뉜 허락은 각 권리 파일에 같은 범위로 적거나 한 문서로 합쳐야 합니다. 저장된 상태가 있는 브라우저는 증거 등록부의 사본을 따로 갖고 있으므로, manifest의 증거 기록을 고친 뒤에는 (이전 감사 로그가 필요하면 먼저 내보내고) **Reset**을 눌러야 합니다. 가져오기(import)로는 한 데이터셋의 번들 권리 파일 여러 개 중 일부만 빼서 범위를 넓힐 수 없습니다. 집단 동의(여러 서명자·역할) 모델은 없습니다.
10. **로컬 SHA-256 체인은 기록된 항목의 수정은 드러내지만, 로그 전체를 교체·삭제하는 것은 외부 앵커(내보낸 체인 헤드·타임스탬프·서명·제3자) 없이는 막지 못합니다.** 한 번에 한 명의 큐레이터가 쓰는 것을 전제로 합니다.
11. **브라우저 상태와 서버 파일은 암호화되지 않습니다.** 서버는 기본적으로 127.0.0.1에 바인딩되고(HOST로 변경 가능) 인증이 없으며, v1.0.8부터 Host 헤더가 이 컴퓨터가 아니면 API와 정적 파일 요청을 모두 거부합니다(DNS rebinding 방지). 동의서 등 민감 파일은 공개 저장소에 올리지 마세요.
12. **규모:** localStorage(Chromium 약 524만 자)에는 감사 로그가 짧을 때 표본 행 약 2만 건, 행마다 기록된 작업이 하나씩 있으면 약 9,500건까지 저장됩니다. 로컬 서버는 약 두 배입니다. v1.0.8부터 브라우저·서버 저장 실패가 Overview에 표시됩니다. 자세한 수치는 `benchmarks/README.md`를 보세요.

## 히스토리

2026-07-01~03에 걸쳐 3열 대시보드 → manifest 기반 거버넌스(Rights Gate/Split/Audit) → 5탭 분리 화면 → Generation Lab → 다크 테마 리디자인 → 개요(Overview) 대시보드 → SHA-256 해시체인/증거 진위성 표시 순으로 반복 개발되었습니다. 이전 버전들의 상세 변경 로그는 `git log`(2026-07-03부터 로컬 저장소 추적 시작)로 확인하세요.

v1.0.8(2026-11): SoftwareX 심사 의견 반영 — `benchmarks/`(확장성·누수 견고성·perceptual hash 실험) 추가, 브라우저·서버 저장 실패 표시, 서버 Host 검사, manifest 철회가 저장된 브라우저 상태보다 우선하도록 수정, 테스트 4건 추가(총 61건), README 한계 항목 보강.

v1.0.9(2026-12): SoftwareX 2차 심사 의견 반영 — 범위가 서로 다른 권리 파일을 합집합으로 읽던 처리를 고쳐, 모든 authentic 권리 파일에 적힌 범위만 증거로 인정하고 충돌을 표시(research 충돌은 차단, 그 밖의 허용된 용도 충돌은 conditional, derivative 충돌은 생성 거부). 가져오기로 번들 권리 파일 일부를 뺄 수 없게 함. 회귀 테스트 7건 추가(총 68건). 번들 데이터, 번들 데이터셋의 게이트 결과, 등록 파일 21개의 해시는 그대로이며, 게이트 처리 시간도 v1.0.8과 같음(`benchmarks/gate_compare.bench.js`).

v1.0.10(2026-12): 저장된 브라우저 상태를 다루는 결함 2건 수정, 그리고 夏布 pilot 기록이 수집을 마친 데이터처럼 읽히지 않도록 수정. (1) 브라우저 프로필에서 처음 연 세션이나 Reset 직후의 세션에서 한 변경이 다음 로드에서 감사 기록과 함께 사라지던 문제: 번들에서 만든 상태에 번들 데이터 리비전이 적히지 않아 이전 릴리스가 저장한 상태로 취급되었고, 큐레이터가 끈 권한이 새로고침 뒤 다시 열렸음(적어도 v1.0.4부터 있던 결함). (2) 번들 데이터 리비전이 바뀌어 감사 체인을 다시 시작할 때, 앱이 쓴 로그에서는 버려진 체인의 마지막 항목이 기록되지 않던 문제(`sha256:` 접두어가 없는 해시만 받아들였고, 기존 테스트도 그런 해시를 썼음. 이 기록이 도입된 v1.0.7부터 있던 결함). 두 건 모두 회귀 테스트 추가. (3) `JXICH-XB-001`의 이미지와 기록은 아직 한 건도 수집되지 않았는데, 데이터셋 기록에는 "320 images + 42 records"와 수집일 2026-07-01이 그런 설명 없이 적혀 있었고 분석 문구도 이미지를 이미 본 것처럼 서술했음. 이제 `volume`은 `target: 320 images + 42 records (none collected yet)`, `collection_date`는 `planned-not-yet-collected`이며, 분석 문구는 수집할 이미지가 무엇을 보여 주어야 하는지를 적음. 이 기록을 확인하는 테스트와, 내용 파일이 저장된 데이터셋만 `collection_date`에 날짜를 적는지 확인하는 테스트 추가. 충돌 규칙 테스트 2건(권리 파일 3개, 범위 목록이 비었거나 없는 파일) 추가(총 74건). 게이트 규칙과 번들 데이터셋의 게이트 결과는 그대로임. 등록 파일 21개 가운데 `data/dataset_manifest.json`의 해시만 바뀌었음. 브라우저에 저장된 데이터셋 기록이 번들 기록보다 우선하므로 번들 데이터 리비전을 바꾸었음(`validated-20261206-release-v1.0.10`): 이전 릴리스가 저장한 상태는 v1.0.10을 처음 열 때 한 번 번들 manifest로 교체되고, 감사 로그는 버려진 로그의 마지막 항목을 기록한 새 항목으로 다시 시작함. 저장된 상태가 필요하면 이전 릴리스에서 먼저 `Export package`로 내보낼 것.
