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

  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) {
    return res.status(503).json({ error: '실시간 식당 목록은 현재 연결되어 있지 않아요.' });
  }

  const { type } = cuisines[cuisine];
  // Places lists distinct types for several dishes normally grouped under Japanese cuisine.
  const strictTypeFiltering = cuisine === '한식' || cuisine === '중식';
  try {
    const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': key,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.businessStatus,places.attributions',
      },
      body: JSON.stringify({
        textQuery: `서울특별시 ${district} ${cuisine} 식당`,
        ...(strictTypeFiltering && { includedType: type, strictTypeFiltering }),
        languageCode: 'ko',
        regionCode: 'KR',
        pageSize: 20,
      }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      console.error('Google Places error', response.status);
      return res.status(502).json({ error: 'Google 지도에서 식당 정보를 가져오지 못했어요.' });
    }

    const { places = [] } = await response.json();
    const addressPattern = new RegExp(`(?:^|\\s)(?:서울특별시|서울시|서울)\\s+${district}(?:\\s|$)`);
    const restaurants = places
      .filter(place => place.displayName?.text && addressPattern.test(place.formattedAddress ?? '') &&
        place.businessStatus === 'OPERATIONAL')
      .slice(0, 6);

    return res.status(200).json({ restaurants });
  } catch (error) {
    console.error('Google Places request failed', error.name);
    return res.status(502).json({ error: 'Google 지도에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요.' });
  }
}
