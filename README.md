# 식권 어디서 써?

먹고 싶은 것과 출발지를 적으면, 비플페이 식권이 되는 가게 3곳과 고른 이유가 나옵니다.

- 만든 사람: 정민수 (SeSAC 금천캠퍼스 × Upstage AX 컨설턴트 양성과정)
- 만든 도구: Solar Works

## 여는 곳

- 현황판: https://dbp-jack.github.io/meal-ticket/
- 식권 서비스: https://dbp-jack.github.io/meal-ticket/app/
- 채점표: https://dbp-jack.github.io/meal-ticket/eval/score.html
- 발표 첫 화면: https://dbp-jack.github.io/meal-ticket/talk/intro.html
- 발표 로드맵: https://dbp-jack.github.io/meal-ticket/talk/roadmap.html

## 내 컴퓨터에서 쓰기

1. `app/index.html`을 두 번 눌러 열면 서비스가 열립니다. 설치할 것은 없습니다.
2. 한 줄로 시험하려면 `node ticket-read/run.js "가비당 안 됐어요"`를 실행합니다.
3. `src` 폴더를 고쳤다면 `node build.js`로 `app/index.html`을 다시 만듭니다.

## 폴더

| 경로 | 들어 있는 것 |
| --- | --- |
| agents-memo.txt, agents-plan.md, agent-*.md | 담당 여덟 개가 맡은 일과 규칙 |
| draft.md, topic.html | 요구사항 일곱 가지와 성공 기준 |
| index.html | 과제 현황판 |
| src/, build.js | 가게 자료, 규칙, 화면 조각과 합치는 명령 |
| app/index.html | 합친 서비스 화면 |
| sample/ | 시험 입력 두 개 |
| ticket-read/ | 한 줄 글을 읽는 스킬, 식권 제보 읽기 |
| work/ | 작업표, 검수 기록, 1차와 2차 실행 결과, 성과지표 측정값 |
| eval/ | 10건 채점 자료와 채점표 |
| talk/ | 발표 첫 화면과 로드맵 |

## 지금 점수

| 지표 | 값 | 목표 |
| --- | --- | --- |
| 질문과 제보를 바르게 읽은 건수 | 1차 7건, 2차 9건 | 10건 중 9건 |
| 추천에 섞인 결제 안 되는 가게 | 18곳 중 0곳 | 0곳 |
| 추천 설명의 품질 | 30점 중 27점 | 27점 |

남은 1건은 목록에 없는 가게 이름을 한 줄에서 읽지 못한 것입니다.

## 지키는 것

- 제보한 사람의 이름과 디스코드 ID는 저장하지 않습니다.
- 대화만으로 가게 상태를 바꾸지 않고 규칙을 통과한 제보로만 바꿉니다.
- 모르는 값은 미확인으로 둡니다.

## 아직 안 되는 것

- 제보는 제보한 브라우저에만 저장됩니다. 다른 사람과 함께 보려면 서버 저장이 필요합니다.
- 디스코드 봇과 오후 9시 메일은 연결하지 않았습니다.

## 출처

지도 길 자료 © OpenStreetMap 기여자
