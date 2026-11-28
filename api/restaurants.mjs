import { cuisines, districts } from '../public/catalog.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'GET 요청만 지원합니다.' });
  }

  const { cuisine, district } = req.query;
  if (typeof cuisine !== 'string' || !Object.hasOwn(cuisines, cuisine) || !districts.includes(district)) {
    return res.status(400).json({ error: '음식 종류와 서울 지역을 확인해 주세요.' });
  }

  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    return res.status(503).json({ error: '아래 Google 지도 링크에서 식당을 바로 찾아보세요.' });
  }

  try {
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: 'gpt-4.1-mini',
        tools: [{ type: 'web_search' }],
        tool_choice: 'required',
        input: `웹에서 서울특별시 ${district}에 있는 ${cuisine} 식당을 찾아 주세요. 서울 ${district} 소재를 출처로 확인할 수 있는 식당만 최대 3곳을 추천해 주세요. 한국어로 식당명, 주소, 출처에서 확인한 메뉴를 평문으로 작성하고 각 식당에 출처를 인용하세요. 확인되지 않은 영업 상태, 평점, 메뉴는 쓰지 마세요. 찾지 못하면 확인된 식당이 없다고 쓰세요.`,
        max_output_tokens: 1100,
        store: false,
      }),
      signal: AbortSignal.timeout(24000),
    });

    if (!response.ok) {
      console.error('OpenAI restaurant search error', response.status);
      return res.status(502).json({ error: '식당 검색에 실패했어요. 아래 Google 지도 링크를 이용해 주세요.' });
    }

    const result = await response.json();
    const parts = result.output.filter(item => item.type === 'message')
      .flatMap(item => item.content.filter(part => part.type === 'output_text'));
    const citations = parts.flatMap(part => part.annotations ?? [])
      .filter(annotation => annotation.type === 'url_citation' && /^https:\/\//i.test(annotation.url));
    const sources = [...new Map(citations.map(({ url, title }) => [url, { url, title }])).values()];
    const answer = parts.map(part => part.text).join('\n').trim();
    if (!answer || sources.length === 0) return res.status(200).json({ answer: '', sources: [] });
    return res.status(200).json({ answer, sources });
  } catch (error) {
    console.error('OpenAI restaurant search failed', error.name);
    return res.status(502).json({ error: '식당 검색에 실패했어요. 아래 Google 지도 링크를 이용해 주세요.' });
  }
}
