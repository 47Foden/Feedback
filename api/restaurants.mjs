import { dishes, districts } from '../public/catalog.mjs';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'GET 요청만 지원합니다.' });
  }

  const { dish, district } = req.query;
  if (!dishes.includes(dish) || !districts.includes(district)) {
    return res.status(400).json({ error: '메뉴와 서울 지역을 확인해 주세요.' });
  }

  const key = process.env.OPENAI_API_KEY;
  if (!key) {
    return res.status(503).json({ error: 'Google 지도 링크에서 식당을 바로 찾아보세요.' });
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
        input: `서울특별시 ${district}에서 실제로 ${dish}를 판매하는 식당을 웹에서 최대 3곳 찾아 주세요. Google 지도에 공개된 메뉴를 우선 확인하고, 필요한 경우 식당 공식 메뉴나 웹에 공개된 메뉴 자료를 확인하세요. 식당명, '서울 ${district}'가 포함된 전체 주소, 실제 메뉴 이름, 메뉴 정보가 있는 검색 결과 URL을 한국어로 반환하세요. 요청 메뉴와 주소를 확인할 수 없는 식당은 제외하세요.`,
        include: ['web_search_call.action.sources'],
        text: { format: {
          type: 'json_schema',
          name: 'restaurant_results',
          strict: true,
          schema: {
            type: 'object',
            properties: {
              restaurants: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    address: { type: 'string' },
                    menu: { type: 'string' },
                    source: { type: 'string' },
                  },
                  required: ['name', 'address', 'menu', 'source'],
                  additionalProperties: false,
                },
              },
            },
            required: ['restaurants'],
            additionalProperties: false,
          },
        } },
        max_output_tokens: 1100,
        store: false,
      }),
      signal: AbortSignal.timeout(24000),
    });

    if (!response.ok) {
      console.error('OpenAI restaurant search error', response.status);
      return res.status(502).json({ error: '식당 검색에 실패했어요. Google 지도 링크를 이용해 주세요.' });
    }

    const result = await response.json();
    const parts = result.output.filter(item => item.type === 'message')
      .flatMap(item => item.content.filter(part => part.type === 'output_text'));
    const sources = new Set([
      ...result.output.filter(item => item.type === 'web_search_call')
        .flatMap(item => item.action?.sources ?? []).map(source => source.url),
      ...parts.flatMap(part => part.annotations ?? [])
        .filter(annotation => annotation.type === 'url_citation').map(annotation => annotation.url),
    ]);
    if (parts.length === 0) return res.status(200).json({ restaurants: [] });

    const { restaurants } = JSON.parse(parts.map(part => part.text).join(''));
    const districtPattern = new RegExp(`(?:^|\\s)서울(?:시|특별시)?\\s+${district}(?:\\s|$)`);
    const seen = new Set();
    const matches = [];
    for (const restaurant of restaurants) {
      const { name, address, menu, source } = restaurant;
      if (!name.trim() || !menu.trim() || !districtPattern.test(address) ||
          !/^https:\/\//i.test(source) || !sources.has(source)) continue;
      const identity = `${name.trim()}|${address.trim()}`;
      if (seen.has(identity)) continue;
      seen.add(identity);
      matches.push(restaurant);
      if (matches.length === 3) break;
    }
    return res.status(200).json({ restaurants: matches });
  } catch (error) {
    console.error('OpenAI restaurant search failed', error.name);
    return res.status(502).json({ error: '식당 검색에 실패했어요. Google 지도 링크를 이용해 주세요.' });
  }
}
