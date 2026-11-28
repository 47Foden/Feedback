# Feedback · 서울한입

메뉴와 서울 25개 구 중 하나를 골라 식당을 찾는 챗봇입니다. 식당 이름, 주소, 메뉴를 카드로 최대 3개 보여주고, 각 카드에서 Google 지도와 메뉴 출처를 열 수 있습니다.

[배포 사이트](https://feedback-nu-five.vercel.app/)

## 사용법

1. 한식·중식·양식·일식 메뉴 중 하나와 서울 자치구를 고른 뒤 **식당 찾기**를 누릅니다. 채팅에 “마포구에서 라멘 찾아줘”라고 입력해도 됩니다.
2. 결과 카드에서 **Google 지도에서 보기**를 눌러 식당을 찾거나 **메뉴 출처**를 열어 메뉴 정보를 확인합니다.
3. “종로구에서”라고 입력하면 메뉴를 유지한 채 지역을 바꿉니다. “초밥으로 바꿔줘”는 지역을 유지하고 메뉴를 바꾸며, “다시”는 마지막 검색을 반복합니다. 새 검색 결과는 이전 카드를 대체하고 채팅 메시지는 화면에 남습니다.

## 검색 파이프라인과 RAG

1. **검색 조건 전달.** 브라우저가 선택한 메뉴와 자치구를 Vercel 서버 함수 `/api/restaurants`에 전달합니다. 서버는 지원하는 메뉴와 서울 자치구인지 검사합니다.
2. **웹 자료 검색.** 서버는 OpenAI Responses API에서 `gpt-4.1-mini`와 `web_search` 도구를 사용합니다. 예를 들어 “서울 마포구에서 라멘을 판매하는 식당”을 찾으라고 요청합니다. 모델은 검색어를 구성하고 필요에 따라 검색을 반복하거나 페이지를 열어 내용을 확인할 수 있습니다. Google 지도에 공개된 메뉴를 우선 참고하도록 요청하며, 식당 공식 메뉴 등 웹 자료도 활용합니다.
3. **결과 생성과 필터링.** 모델이 찾은 자료를 바탕으로 식당명, 주소, 메뉴명, 출처 URL을 JSON으로 반환합니다. 서버는 주소에 선택한 자치구가 포함되고 HTTPS 출처 URL이 검색 응답에 등장하는 결과만 남깁니다. 중복을 제거하고 모델이 반환한 순서대로 최대 3개를 보여줍니다.
4. **지도 링크 제공.** 브라우저가 식당명과 주소로 Google 지도 검색 URL을 만듭니다. Google 지도에서의 검색은 사용자가 링크를 열 때 실행됩니다. 앱 서버의 식당 검색 요청은 OpenAI로 전송됩니다.

이 흐름은 외부 자료를 검색해 생성에 활용한다는 점에서 **검색 증강 생성(RAG)**에 해당합니다. 검색과 자료 제공은 OpenAI의 관리형 웹 검색 도구가 담당합니다. 프로젝트에는 자체 문서 인덱스나 벡터 DB가 없으며, API 응답만으로 OpenAI 내부의 검색 인덱스나 순위 알고리즘을 확인할 수 없습니다.

서버가 검사하는 범위는 주소 문자열과 검색 응답에 포함된 출처 URL입니다. 출처 페이지의 메뉴 해석은 모델에 의존하며, 결과 순서는 별점이나 거리 기준으로 재정렬하지 않습니다. 영업시간과 실제 메뉴는 방문 전에 식당에서 확인할 수 있습니다.

public/catalog.mjs에 미리 정의된 메뉴 목록(dishes)과 서울 자치구 목록(districts)이 있고, 채팅에서 공백을 제거한 뒤 두 목록을 각각 includes()로 확인-api/restaurant.mjs

[OpenAI 웹 검색 도구 문서](https://platform.openai.com/docs/guides/tools-web-search)

## 로컬 실행

```bash
git clone https://github.com/47Foden/Feedback.git
cd Feedback
npx vercel dev
```

터미널에 표시되는 로컬 주소를 브라우저에서 엽니다. 식당 카드를 표시하려면 `vercel.json`과 같은 폴더에 `.env.local`을 만들고 아래 변수를 설정한 뒤 개발 서버를 다시 시작합니다.

```env
OPENAI_API_KEY=발급받은_키
```

키는 서버 함수에서만 사용하며, `.env.local`은 Git 추적에서 제외됩니다. 키 없이도 검색 조건을 담은 Google 지도 링크를 열 수 있습니다.

## Vercel 배포

1. Vercel에서 이 저장소를 가져옵니다. 프리셋은 **Other**이며 정적 파일은 `public/`, 서버 함수는 `api/`에 있습니다.
2. 웹 검색 기반 식당 추천을 켜려면 프로젝트의 **Settings → Environment Variables**에서 `OPENAI_API_KEY`를 추가하고 **Production**에 적용합니다.
3. 배포합니다. 배포한 뒤 환경 변수를 추가했다면 다시 배포합니다.

## 프로젝트 구조

| 경로 | 역할 |
| --- | --- |
| [`public/index.html`](public/index.html) / [`public/style.css`](public/style.css) | 메뉴·지역 선택, 채팅, 결과 화면 |
| [`public/app.mjs`](public/app.mjs) | 채팅에서 검색 조건 유지, 결과 카드와 Google 지도 링크 표시 |
| [`public/catalog.mjs`](public/catalog.mjs) | 메뉴와 서울 자치구 목록 |
| [`api/restaurants.mjs`](api/restaurants.mjs) | OpenAI 웹 검색 호출과 식당 결과 필터링 |
| [`vercel.json`](vercel.json) | Vercel 배포 설정 |
