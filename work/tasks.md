# 작업표

같은 파일은 한 대화만 고칩니다. 만든 대화가 자기 결과를 채점하지 않고 리뷰 담당이 따로 봅니다.

## 1차: 돌아가는 화면 만들기

| 번호 | 작업 | 입력 | 출력 | 통과 기준 | 담당 | 스킬 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | 가게 20곳 자료 정리 | 교육생 공유 목록, 지도에서 확인한 주소 | src/data.js | 20곳이고 결제 가능 14, 결제 불가 4, 확인 필요 2다. 주소를 모르는 가게는 좌표가 비어 있다 | 식권 데이터 담당 | 없음 |
| 2 | 추천과 제보 규칙 | src/data.js, sample/input-1.txt, sample/input-2.txt | src/rules.js | input-1은 정든소문난순대국 217m, 진영면옥 401m 두 곳이 이 순서로 나온다. input-2는 파리바게뜨 금천독산점, 결제 안 됨, 샌드위치로 읽는다 | 식권 로직 담당 | 없음 |
| 3 | 찾기, 추천, 제보, 가게 정보, 지도 화면 | src/data.js, src/rules.js | src 폴더의 화면 파일 | 결제 불가와 확인 필요 가게는 추천에 나오지 않는다. 제보 뒤 바뀐 상태가 목록에 바로 보인다 | 식권 개발 담당 | 없음 |
| 4 | 한 파일로 합치기 | src 폴더, build.js | app/index.html | 인터넷이 없어도 열린다. 카드 14장이 가까운 순으로 나오고 휴대폰 폭 390에서 옆으로 밀리지 않는다 | 식권 개발 담당 | 없음 |

## 2차: 확인하고 고치기

| 번호 | 작업 | 입력 | 출력 | 통과 기준 | 담당 | 스킬 |
| --- | --- | --- | --- | --- | --- | --- |
| 5 | 통과 기준 대조 | work/tasks.md, app/index.html | work/review.md | 1~4번마다 맞음 또는 불일치와 이유를 한 줄씩 적는다 | 식권 리뷰 담당 | 없음 |
| 6 | 10건 시험 | eval/cases.csv, src/rules.js | work/run1.csv, eval/score.html | 10건 모두 기대 답과 실제 답이 나란히 있다 | 식권 평가 담당 | 식권 제보 읽기 |
| 7 | 틀린 것 하나 고치고 다시 시험 | work/run1.csv | src/rules.js, work/run2.csv, app/index.html | 같은 10건에서 1차보다 점수가 오르고 맞던 것이 틀리지 않는다 | 식권 로직 담당, 식권 평가 담당 | 식권 제보 읽기 |

## 3차: 함께 보는 저장 서버, 런치봇, 메일

| 번호 | 작업 | 입력 | 출력 | 통과 기준 | 담당 | 스킬 |
| --- | --- | --- | --- | --- | --- | --- |
| 8 | 제보 규칙 고치기 | src/rules.js | src/rules.js, src/state.js | 결제 가능이던 곳은 한 명이 안 됐다고 하면 확인 필요, 두 명이면 결제 불가가 된다. 10건 시험의 답이 2차와 같다 | 식권 로직 담당 | 없음 |
| 9 | 제보를 쌓는 서버 | src/rules.js, src/state.js | server/clean.js, server/db.js, server/lunch.js, server/web.js, api/state.js, api/report.js, api/cancel.js | 제보와 취소가 한 줄씩 쌓이고 지워지지 않는다. 사람 이름과 연락처는 저장되지 않는다 | 식권 개발 담당 | 없음 |
| 10 | 화면을 서버에 연결 | src 폴더 | src/share.js, app/index.html | 한 브라우저에서 보낸 제보가 다른 브라우저에도 보인다. 내 컴퓨터에서 서버 없이 열면 그 브라우저에만 저장한다 | 식권 개발 담당 | 없음 |
| 11 | 런치봇 명령 | server/lunch.js | server/bot.js, api/discord.js, tools/discord-setup.js | /추천이 웹과 같은 곳을 고른다. /제보는 위치부터 묻고, 누르면 바로 반영된다 | 식권 개발 담당 | 없음 |
| 12 | 밤 9시 메일 | server/lunch.js | server/mail.js, api/mail.js | 결제가 안 되는 매장을 한 통에 담고 하루에 한 통만 보낸다. 비플페이 주소로는 보내지 않는다 | 식권 개발 담당 | 없음 |
| 13 | 서버, 런치봇, 메일 검사 | server 폴더 | server/test.js | 검사 66개가 모두 통과한다 | 식권 평가 담당 | 없음 |

DB와 디스코드 시험 채널은 2026-12-29에 연결했습니다.

## 4차: 다시 채점하고 발표 준비하기

| 번호 | 작업 | 입력 | 출력 | 통과 기준 | 담당 | 스킬 |
| --- | --- | --- | --- | --- | --- | --- |
| 14 | 문장 20건을 네 가지로 채점 | src/rules.js, src/data.js | eval/cases20.js, eval/score20.js, work/score20-rule.csv | 추천 10건과 제보 10건의 결과가 정답과 나란히 있고 이해, 결과, 안전, 설명 점수가 따로 나온다 | 식권 평가 담당 | 없음 |
| 15 | 메일을 Resend로 보내기 | server/mail.js | server/mail.js, server/test.js, package.json, README.md | 검사 68개가 모두 통과한다. 받는 주소가 비플페이면 보내지 않는다 | 식권 개발 담당 | 없음 |
| 16 | 현황판 최신화 | work/run2.csv, work/metric.csv, work/score20-rule.csv | index.html, topic.html, draft.md | 현황판의 점수가 work 폴더의 값과 같다. 확인하지 않은 것은 시험 중이나 진행 중으로 적는다 | 식권 문서 담당 | 없음 |
| 17 | 발표 화면과 대본 | topic.html, index.html | talk/intro.html, talk/roadmap.html, talk/script.md | 화면 두 장이 각각 한 화면에 들어가고 가장 작은 글자가 24px 이상이다. 숫자가 topic.html과 같다 | 식권 문서 담당 | 없음 |
| 18 | 런치봇 지도 링크 | server/bot.js, src/data.js | server/bot.js, server/test.js | 검사 70개가 모두 통과한다. /추천, /확인, /제보의 답에 카카오맵 링크와 걸어가는 길이 있다 | 식권 개발 담당 | 없음 |
| 19 | 제보 취소 고치기 | server/lunch.js, src/share.js | server/lunch.js, src/share.js, server/test.js, app/index.html | 검사 73개가 모두 통과한다. 같은 제보를 두 번 보내고 한 번 취소하면 가게 상태가 처음으로 돌아오고, 다른 사람의 제보는 남는다 | 식권 개발 담당 | 없음 |
| 20 | 밤 9시 메일 예약 켜기 | vercel.json, api/mail.js | vercel.json | 더한 줄이 한 줄뿐이고 Vercel에 예약이 등록된다. 받는 곳은 시험 주소뿐이다 | 식권 개발 담당 | 없음 |
| 21 | 발표 파일을 PoC와 평가 항목에 맞추기 | topic.html, work/metric.csv, work/score20-rule.csv | talk/intro.html, talk/roadmap.html, talk/script.md | 화면 두 장이 각각 한 화면에 들어가고 가장 작은 글자가 24px 이상이다. 숫자가 topic.html과 같다. 대본의 시간표가 7분 안에서 평가 항목 5개를 차례로 다룬다 | Claude(Solar Works 밖에서 직접 고침) | 없음 |

## 5차: 추천 질문과 제보 고도화

| 번호 | 작업 | 입력 | 출력 | 통과 기준 | 담당 | 스킬 |
| --- | --- | --- | --- | --- | --- | --- |
| 22 | 제보 단추와 취소 고치기 | src/store.js, src/report.js, src/share.js, server/bot.js, server/lunch.js | 같은 파일, src/store.css, server/test.js, app/index.html | 검사 77개가 모두 통과한다. 제보한 가게에는 알린 내용이 먼저 나온다. 화면을 떠나거나 새로고침해도 고치기와 취소가 된다. 20건 채점 결과는 그대로다 | 식권 개발 담당 | 없음 |
| 23 | 목표, 로드맵, 회고 맞추기 | work/score20-rule.csv | index.html, topic.html, draft.md, talk/roadmap.html, talk/script.md, README.md, handoff.md | 추천 질문 7건과 제보 8건이 모든 문서에서 같고, 시간 지표가 없다 | 식권 문서 담당 | 없음 |
| 24 | 추천 질문과 제보 고도화 | eval/cases20.js, handoff.md의 정한 것 | src/, server/, api/read.js, app/, eval/ | 검사 28개와 84개가 통과한다. 20건에서 추천 질문과 제보가 각각 9건 이상이고 위험한 오류가 0건이다 | 식권 개발 담당 | 없음 |
| 25 | 바뀐 점수와 로드맵 맞추기 | work/score20-solar.csv, work/score-last-solar.csv | index.html, talk/, README.md, handoff.md | 문장 20건은 20건, 처음 보는 20건은 15건으로 모든 문서가 같다 | 식권 문서 담당 | 없음 |
| 26 | 목록에 없는 메뉴와 못 읽은 말 안내 | src/rules.js, server/solar.js | src/rules.js, src/reco.js, server/bot.js, app/index.html | 마라탕, 피자에 다른 가게를 고르지 않는다. 다 읽지 못했으면 알린다. 검사가 모두 통과하고 20건 점수가 떨어지지 않는다 | 식권 개발 담당 | 없음 |
| 27 | 결과가 섞인 제보 읽기 | eval/cases-last.js의 틀린 제보 3건 | src/rules.js, src/data.js, server/solar.js, eval/cases-report.js, eval/cases-mixed.js, eval/score20.js, server/test-solar.js | 틀렸던 제보 3건을 맞힌다. 헷갈리는 제보 130건을 거꾸로 읽지 않고, 모르면 사용자에게 고르게 한다. 앞서 채점한 60건의 점수가 떨어지지 않는다 | 식권 개발 담당 | 없음 |
| 28 | 결제되는 곳에는 문제만 받기 | src/, server/bot.js | src/store.js, src/report.js, src/share.js, src/state.js, server/bot.js, server/lunch.js, server/test.js, app/index.html | 결제되는 가게에는 웹과 런치봇 어디에도 '됐어요'나 등록 단추가 없고 '결제가 안 됐어요'만 있다. 이유를 고르면 확인할 때까지 추천에서 빠진다. 검사 95개가 통과한다 | 식권 개발 담당 | 없음 |
| 29 | 문제 제보 검토와 운영 화면 | server/lunch.js, server/db.js | server/watch.js, server/watch-lock.js, api/watch.js, api/tick.js, watch/, tools/watch-link.js, server/test-watch.js, vercel.json | 열쇠가 든 링크로만 열린다. 검토한 결과가 웹과 런치봇에 바로 반영되고 되돌릴 수 있다. 쓴 횟수만 세고 문장과 사람은 남기지 않는다. 검사 36개가 통과한다 | 식권 개발 담당 | 없음 |
| 30 | 바뀐 점수와 문서 맞추기 | work/score20-solar.csv, work/score-new-solar.csv, work/score-last-solar.csv, work/score-report-solar.csv | index.html, talk/, README.md, handoff.md | 새로 만든 문장의 처음 점수(12건), 두 곳을 고친 점수(15건), 모두 고친 지금 점수(20건)를 나눠 적고, 모든 문서의 숫자가 채점 파일과 같다 | 식권 문서 담당 | 없음 |
| 31 | 먹고 남긴 말 읽기 | '맛있어요'라고 올라온 곳은 비플페이가 되는 곳이라는 사용자의 결정 | src/rules.js, server/solar.js, src/report.js, eval/cases-taste.js, server/test-solar.js, app/index.html | 먹고 남긴 말 163건을 거꾸로 읽지 않는다. 결제 이야기가 있으면 그쪽을 따르고, 들은 말이나 안 가 본 곳 이야기는 정하지 않는다. 앞서 채점한 80건의 점수가 떨어지지 않는다 | 식권 개발 담당 | 없음 |
| 32 | 제로페이만 확인된 곳 올리기 | 교육생이 디스코드에 공유한 제로페이 목록(12월 22일 기준) 42곳 | src/data.js, src/report.js, src/find.js, src/store.js, server/bot.js, server/watch.js, watch/, server/test.js, server/test-watch.js, app/index.html | 이미 있는 4곳을 뺀 38곳이 제보 화면과 런치봇에 나오고 추천에는 나오지 않는다. 됐다는 제보가 한 명이면 가능 제보, 두 명이면 결제 가능이 된다. 검사 99개와 37개가 통과한다 | 식권 개발 담당 | 없음 |
| 33 | 바뀐 숫자와 문서 맞추기 | src/data.js, eval/ | index.html, talk/, README.md, handoff.md, ticket-read/SKILL.md, eval/cases20.js, eval/cases-new.js, eval/cases-last.js | 결제 가능 15곳, 제로페이만 확인 38곳, 확인 필요 1곳, 결제 불가 4곳이 모든 문서에서 같다. 바꾼 정답과 까닭을 채점 파일에 적는다 | 식권 문서 담당 | 없음 |
| 34 | 가게 이름 찾기 | '메가커피 홈플러스 금천사거리'가 없다고 나온 것 | src/names.js, src/report.js, src/state.js, server/lunch.js, server/bot.js, eval/cases-names.js, eval/score-ask.js, server/test.js, app/index.html | 등록된 이름, 낱말 차례, 뒤에 붙은 메뉴가 달라도 찾는다. 이름 50건과 한 줄 제보 26건에서 90% 이상 찾고, 비슷하기만 한 가게로 정하지 않는다 | 식권 개발 담당 | 없음 |
| 35 | 카페 추천과 같은 식당만 나오는 문제 | 카페와 '500m 이내 식당'의 추천 결과 | src/rules.js, src/ask.js, src/reco.js, server/bot.js, eval/cases-words.js, eval/cells.js, app/index.html | 디저트, 일식, 양식 같은 말을 규칙이 읽는다. 넓은 질문의 처음 세 곳이 늘 같지 않고, 다음 단추로 모든 곳을 겹치지 않게 본다. 결제를 모르는 곳은 추천과 섞지 않는다. 떼어 둔 28건에서 90% 이상 맞힌다 | 식권 개발 담당 | 34 |
| 36 | 가게의 메뉴 추천 | src/data.js의 메뉴 | src/ask.js, src/reco.js, server/bot.js, ticket-read/run.js, app/index.html | '본죽 메뉴 추천'에 그 가게의 메뉴와 가격으로 답한다. 메뉴를 모르는 가게는 모른다고 답하고 대신 갈 곳을 보여 준다 | 식권 개발 담당 | 34 |
| 37 | 못 읽은 말 모으고 배우기 | server/solar.js, server/watch.js | server/learn.js, server/db.js, server/clean.js, api/read.js, api/watch.js, watch/, server/test-db.js, server/test-solar.js, server/test-watch.js | 못 읽은 문장을 이름을 지우고 모은다. 세 번 같은 뜻이면 배우고, 채점 문장이 하나라도 나빠지면 배우지 않는다. 결제 말과 별명은 사람이 골라야 배운다. 30일이 지나거나 500건이 넘으면 지운다 | 식권 개발 담당 | 35 |
| 38 | 바뀐 점수와 문서 맞추기 | work/score-ask.csv | index.html, README.md, handoff.md, ticket-read/SKILL.md, work/ | 처음 읽힌 점수와 고치면서 본 점수를 나눠 적고, 모든 문서의 숫자가 채점 파일과 같다 | 식권 문서 담당 | 없음 |
| 39 | 흔한 말 읽기 | 규칙이 못 읽은 음식 말 12개(고기, 집밥, 해물 등) | src/rules.js, src/ask.js, eval/cases-words.js, server/test-solar.js, app/index.html, work/score-ask.csv | 12개를 모두 Solar 없이 읽는다. 떼어 둔 16건에서 90% 이상 맞힌다. 못 먹는다고 한 재료가 든 가게를 고르지 않는다. 앞서 채점한 점수가 떨어지지 않는다 | 식권 개발 담당 | 35 |
| 40 | 발표 로드맵 맞추기 | index.html의 로드맵 | talk/roadmap.html, talk/script.md, index.html, README.md, handoff.md, work/ | 발표 로드맵과 대본의 시점별 할 일이 현황판과 같다. 로드맵 화면이 한 화면에 들어간다 | 식권 문서 담당 | 39 |
| 41 | 한 줄 제보를 Solar와 규칙이 함께 읽기 | src/rules.js, server/solar.js | src/rules.js, src/share.js, src/report.js, src/ask.js, server/solar.js, server/test-solar.js, eval/score20.js, eval/score-read.js, eval/cases-read.js, app/index.html | 거꾸로 읽어 미리 골라 둔 것이 0건이다. 앞서 채점한 점수가 떨어지지 않는다. 뜻이 반대이거나 답이 늦으면 결과를 고르지 않는다. 검사 실패 0 | 식권 개발 담당 | 39 |
| 42 | 고른 답을 예문으로 모으고 제로페이 답하기 | server/learn.js, server/db.js | server/learn.js, server/db.js, server/test-db.js, server/bot.js, api/report.js, src/ask.js, src/reco.js, watch/watch.js | 예문에 가게 이름, 사람 이름, 연락처가 없다. 사람마다 다르게 고른 말은 쓰지 않는다. 제로페이만 확인된 가게는 직접 물었을 때만 따로 나온다 | 식권 개발 담당 | 41 |
| 43 | 말을 읽는 순서 그림과 문서 맞추기 | 41, 42번 결과 | talk/03-read-before.png, talk/04-read-after.png, talk/index.html, talk/script.md, index.html, README.md, handoff.md, work/ | 그림의 순서와 예시가 실제 동작과 같다. 현황판과 발표 화면에서 그림이 열린다. 폭 390과 1280에서 넘치지 않는다 | 식권 문서 담당 | 42 |
| 44 | 검색, 메뉴 더 보기, 상관없는 추천 고치기 | 12월 31일 사용자가 써 보고 알린 문제 다섯 가지 | src/rules.js, src/ask.js, src/names.js, src/data.js, src/state.js, src/ui.js, src/find.js, src/store.js, src/reco.js, src/share.js, src/wide.js, src/base.css, src/map.css, src/wide.css, server/bot.js, server/clean.js, server/test.js, server/test-solar.js, eval/cases20.js, eval/cases-last.js, eval/cases-new.js, app/index.html, README.md, handoff.md, index.html | 가게와 메뉴를 검색한다. 쭈꾸미를 어떻게 적어도 쭈꾸미 파는 곳만 나오고, 모르는 음식이면 가게를 고르지 않는다. 메뉴가 많으면 펼쳐 본다. 지도 위 상태 세 개를 누르면 그 상태의 가게가 모두 나온다. 북창동순두부 독산점이 목록과 지도에 나온다. 앞서 채점한 점수가 떨어지지 않는다. 검사 실패 0 | 식권 개발 담당 | 43 |
| 45 | 비개발자가 읽는 리드미 만들기 | 예전 커밋의 app/, 지금 서비스 화면, work/review.md | README.md, README-dev.md, images/, handoff.md, work/ | 리드미만 읽어도 무엇을 하는 서비스인지, 무엇이 나아졌는지 알 수 있다. 개선 전 화면은 그때의 코드로 찍은 실제 화면이다. 옮긴 기술 설명과 점수에서 빠진 줄이 없다 | 식권 문서 담당 | 44 |
| 46 | 리드미에 작업 기록 넣기 | 사용자가 쓴 작업 기록 PDF(33쪽) | README.md, README-dev.md, talk/work-story.pdf, images/work-story.png, work/ | 리드미에서 작업 기록 PDF를 열 수 있다. 소개 글의 내용과 숫자가 PDF와 같다 | 식권 문서 담당 | 45 |
| 47 | 리드미 본문을 Solar Works가 다시 쓰기 | README.md, draft.md | README.md, work/ | 본문을 Solar Works가 쓴다. 숫자, 그림, 링크가 바뀌지 않고 사실과 다른 문장이 없다 | 식권 문서 담당 | 46 |
| 48 | 추천과 제보 플로우 그림 넣기 | 웹과 런치봇을 나란히 그린 플로우 그림 2장 | README.md, images/flow-bot-reco.png, images/flow-bot-report.png, work/ | 리드미에서 두 그림을 볼 수 있다. 그림과 설명이 지금 코드와 같다 | 식권 문서 담당 | 47 |
| 49 | 만든 환경의 제한 밝히기 | 작업 기록 PDF, Solar Works 대화 기록 | README.md, images/flow-bot-report.png, work/ | 리드미에서 Solar Works의 제한과 그에 맞춰 바꾼 방법을 알 수 있다. 제보 그림의 예시에 실제 가게 이름이 없다 | 식권 문서 담당 | 48 |
| 50 | 발표용 그림의 가게 이름 바꾸기 | talk/03-read-before.png, talk/04-read-after.png | talk/03-read-before.png, talk/04-read-after.png, work/ | 두 그림의 예시에 실제 가게 이름이 없다. 나머지 화면은 이전과 같다 | 식권 문서 담당 | 49 |
| 51 | 규칙이 모르는 말만 Solar에 묻기 | src/rules.js, server/solar.js, 새 문장 200건 | src/rules.js, src/share.js, src/report.js, server/solar.js, server/test-solar.js, eval/score20.js, eval/score-read.js, eval/cases-wild.js, app/index.html, index.html, README.md, README-dev.md, handoff.md, talk/index.html, talk/script.md, talk/04-read-after.png, images/flow-bot-report.png, work/ | 규칙이 확실히 읽은 제보는 Solar에 묻지 않는다. 기존 채점과 새 200건의 맞은 수가 전보다 낮아지지 않고, 됨과 안 됨을 거꾸로 읽은 것이 0건이다 | 식권 로직 담당 | 50 |
| 52 | 상황만 말해도 알아듣기 | 상황 표 32가지, server/solar.js, src/rules.js | src/rules.js, src/ask.js, src/reco.js, src/share.js, server/solar.js, server/bot.js, server/learn.js, server/test-solar.js, eval/cases-situation.js, eval/score-situation.js, eval/score-read.js, app/index.html, README.md, README-dev.md, handoff.md, work/ | 표에 없는 상황을 정답을 먼저 잠그고 읽혀 고치기 전보다 많이 맞힌다. 자료가 없는 것은 모른다고 답한다. 기존 채점이 낮아지지 않고 결제를 거꾸로 읽은 것이 0건이다. 검사 실패 0 | 식권 개발 담당 | 51 |
