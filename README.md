# XSD Util (프론트엔드)

SAP EAI(PI/PO ESR, CPI)용 Data Type / Message Type XSD를 만드는 웹 도구입니다.
Vue 3 + TypeScript + Tailwind CSS v4 + Vite.

## 실행

```bash
npm install
npm run dev        # 개발 서버 (http://localhost:5173)
npm run build      # 타입 체크 + 프로덕션 빌드 (dist/)
npm test           # 핵심 로직 단위 테스트 (vitest)
```

Node.js 20.19 이상(22 권장)이 필요합니다.

백엔드(`xsd_util_back`, Spring Boot)를 `./gradlew bootRun` 으로 8080 에 띄우면 개발 서버가 `/api` 요청을 그쪽으로 넘깁니다(`vite.config.ts` 의 proxy).
백엔드 없이도 편집·다운로드는 동작하고, 서버 기능(문서·버전·스니펫·가져오기)만 안내 메시지를 띄웁니다.

## 구조

```
src/
  core/                 화면과 무관한 순수 로직 (단위 테스트 대상)
    types.ts            FieldNode, XsdDocument 등 데이터 모델
    tree.ts             들이기/내밀기/이동/삽입/삭제/드롭, 붙여넣기 파싱, 검증
    xsd.ts              XSD 생성 (노드별 라인 범위 포함 → 미리보기 하이라이트)
    keymap.ts           단축키 단일 정의 (키 처리·툴팁·우클릭 메뉴·도움말이 모두 여기서 읽음)
    presets.ts          JDBC 속성 프리셋
    core.test.ts        단위 테스트
  api/
    client.ts           백엔드 API 호출 (문서·버전·Diff·가져오기·스니펫·프리셋)
  composables/
    useEditor.ts        문서 상태, 선택, 편집, 실행 취소/다시 실행, 클립보드, 자동 저장
  components/
    AppHeader.vue       이름·Namespace·DT/MT·저장·다운로드
    EditorToolbar.vue   툴바 (Occurrence·붙여넣기 메뉴, 검색)
    FieldGrid.vue       트리 그리드: 키보드 탐색, 셀 편집, 드래그로 이동·레벨 조정
    XsdPreview.vue      XSD 미리보기 (선택 필드 하이라이트)
    JdbcAttrPanel.vue   JDBC 속성 적용 패널
    ContextMenu.vue     우클릭 메뉴
    ShortcutsModal.vue  단축키 도움말 (?)
    EmptyState.vue      첫 화면 (붙여넣기 안내)
    StatusBar.vue       모드·선택 수·경고·상황별 단축키
    DocumentDrawer.vue  서버 문서 목록, 버전 기록·불러오기·비교
```

## 동작 메모

- 편집 중인 내용은 브라우저 localStorage(`xsd-util:doc:v1`)에 자동 저장됩니다.
- `Ctrl+S` / "서버 저장"은 서버에 저장하고, 내용이 바뀐 경우 새 버전을 만듭니다. 다른 곳에서 먼저 저장했으면 409 로 거절됩니다.
- 서버에 보낼 때 접힘 상태(collapsed)는 빼고 보냅니다(접기만 해서 새 버전이 생기지 않도록).
- 엑셀에서 붙여넣으면 각 행의 첫 번째 열을 필드명으로 읽고, 모두 같은 레벨로 들어옵니다.
- 툴 안에서 복사한 구조는 하위 필드·속성까지 유지된 채 붙여넣어집니다. 엑셀에는 필드명만 붙습니다.
- 새 필드 기본값: 타입 `xsd:string`, Occurrence `0..1`.
- 단축키는 그리드에 포커스가 있을 때만 동작합니다(`Ctrl+S`는 어디서나). 전체 목록은 `?`.
