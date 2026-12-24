# 수업용 문법 블록

수업 만들기, 빠른 수업, 내 문법, 문법 뚝딱 만들기, 개별수업에서 새로 고르는 문법은 `app/src/components/grammar/focus/catalog.ts`의 `library`를 기준으로 한다. 19개 영역에 세부 365개, 종합 84개, 비교 112개, 총정리 19개가 있다.

- 여러 블록은 `FocusPicker`, 한 블록은 `ChooseFocus`로 고른다. 수업에는 `makeSlide`로 담고, 내 문법에는 `focusPreset`으로 저장한다. 선택한 표현과 탭 순서는 `FocusPlan`에 보관한다.
- 준비·발표 화면에서는 `resolveFocus`로 저장된 자료를 읽고 `FocusBoard`로 표시한다. 선생님이 편집한 장면과 그림을 우선한다. 이전 170개 식별자는 `sourceMap.ts`로 해석한다. 기존 수업을 여는 것만으로 저장 원본을 덮어쓰지 않는다.
- 새 문법 블록을 고르는 메뉴에 `GRAMMAR_POINTS`를 연결하지 않는다. 기존 자료, 전용 게임과 워크북은 별도 데이터에 의존한다.
- 사진에서는 `extract-textbook`의 `focus.ts`가 인쇄된 예문과 해당 주제·표현을 추출하고 검증한다. 앱의 `photoPlan`이 수업 범위에 맞는 탭과 문제를 구성한다. 문법 생성 응답 형식이 바뀌었으므로 앱과 함수의 버전을 함께 맞춘다.

## 목록 변경 후 검사

`app` 폴더에서 주제명이나 포함 표현을 바꾼 뒤 `node scripts/sync-focus-catalog.mjs`로 함수의 목록을 갱신한다. 아래 두 검사는 목록 일치, 기존 자료 변환, 탭 렌더링, 사진 분석 결과의 변환을 확인한다. 실제 사진 인식은 배포 전 검증 환경에서 별도로 확인한다.

```sh
node scripts/sync-focus-catalog.mjs --check
node scripts/check-focus-grammar.mjs
```

수동 확인 시 ‘can 부탁’을 검색해 ‘Can you로 부탁하기’를 수업에 담고 예문과 해석을 편집한다. ‘조동사 전체’의 첫 화면에는 can, may, must, should가 함께 보여야 한다. 사진에서 네 표현만 선택된 경우 다른 조동사 문제가 나오지 않아야 한다.
