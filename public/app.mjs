import { cuisines, districts } from './catalog.mjs';

const conversation = document.querySelector('#conversation');
const choices = document.querySelector('#choices');
const reset = document.querySelector('#reset');
let activeSearch;

function element(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function message(text, user = false) {
  return conversation.appendChild(element('p', text, user ? 'bubble user' : 'bubble'));
}

function start(focus = false) {
  activeSearch?.abort();
  activeSearch = undefined;
  conversation.replaceChildren();
  choices.replaceChildren();
  reset.hidden = true;
  message('안녕하세요! 오늘은 어떤 음식이 당기세요?');
  const grid = choices.appendChild(element('div', '', 'cuisines'));

  for (const [name, cuisine] of Object.entries(cuisines)) {
    const button = grid.appendChild(element('button', '', 'cuisine'));
    const icon = element('span', cuisine.icon, 'food-icon');
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, element('strong', name), element('small', cuisine.detail));
    button.addEventListener('click', () => chooseDistrict(name));
  }

  if (focus) grid.firstElementChild.focus();
}

function chooseDistrict(cuisine) {
  reset.hidden = false;
  message(cuisine, true);
  message('서울 어느 구에서 식사할까요?');
  const form = element('form', '', 'district-form');
  const label = element('label', '서울 지역', 'sr-only');
  label.htmlFor = 'district';
  const select = element('select', '');
  select.id = 'district';
  select.required = true;
  const placeholder = new Option('지역을 선택해 주세요', '', true, true);
  placeholder.disabled = true;
  select.add(placeholder);
  for (const district of districts) select.add(new Option(district, district));
  const submit = element('button', '추천 받기', 'primary');
  form.append(label, select, submit);
  choices.replaceChildren(form);
  select.focus();
  form.addEventListener('submit', event => {
    event.preventDefault();
    search(cuisine, select.value);
  });
}

function mapsLink(query, id) {
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', query);
  if (id) url.searchParams.set('query_place_id', id);
  return url.href;
}

function link(text, href) {
  const anchor = element('a', text, 'maps-link');
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

function renderRestaurants(restaurants) {
  const list = element('ul', '', 'restaurants');
  for (const place of restaurants) {
    const name = place.displayName.text;
    const card = list.appendChild(element('li', '', 'restaurant'));
    card.append(element('h3', name), element('p', place.formattedAddress));
    if (place.rating) {
      const count = place.userRatingCount ? ` · 리뷰 ${place.userRatingCount.toLocaleString('ko-KR')}개` : '';
      card.append(element('p', `★ ${place.rating.toFixed(1)}${count}`, 'rating'));
    }
    card.append(link('Google 지도에서 상세 정보 보기', mapsLink(`${name} ${place.formattedAddress}`, place.id)));
    for (const attribution of place.attributions ?? []) {
      if (!attribution.provider) continue;
      if (/^https?:\/\//i.test(attribution.providerUri ?? '')) {
        card.append(link(attribution.provider, attribution.providerUri));
      } else {
        card.append(element('p', attribution.provider));
      }
    }
  }
  conversation.append(list, element('p', 'Google Maps', 'attribution'));
}

async function search(cuisine, district) {
  const controller = new AbortController();
  activeSearch = controller;
  choices.replaceChildren();
  message(district, true);
  const heading = message(`${district}에서 먹기 좋은 ${cuisine} 메뉴를 골라봤어요.`);
  heading.tabIndex = -1;
  heading.focus();
  const menu = conversation.appendChild(element('ul', '', 'dishes'));
  for (const dish of cuisines[cuisine].dishes) menu.append(element('li', dish));
  conversation.append(element('p', '추천 메뉴예요. 실제 판매 메뉴는 식당 상세 정보에서 확인해 주세요.', 'note'));
  const status = message('Google 지도에서 식당을 찾고 있어요…');
  try {
    const params = new URLSearchParams({ cuisine, district });
    const response = await fetch(`/api/restaurants?${params}`, { signal: controller.signal });
    const result = await response.json();
    if (controller.signal.aborted) return;
    if (!response.ok) throw new Error(result.error);
    status.remove();
    if (result.restaurants.length) {
      message(`Google 지도에서 찾은 ${district} 식당이에요.`);
      renderRestaurants(result.restaurants);
    } else {
      message('이 조건에 맞는 식당을 찾지 못했어요.');
    }
  } catch (error) {
    if (controller.signal.aborted) return;
    status.remove();
    message(error instanceof SyntaxError ? '지금은 실시간 식당 목록을 불러올 수 없어요.' : error.message || '식당을 불러오지 못했어요.');
  }
  choices.append(link(`Google 지도에서 ${district} ${cuisine} 검색`, mapsLink(`서울 ${district} ${cuisine} 식당`)));
}

reset.addEventListener('click', () => start(true));
start();
