import { cuisines, dishes, districts } from './catalog.mjs';

const conversation = document.querySelector('#conversation');
const filters = document.querySelector('#filters');
const composer = document.querySelector('#composer');
const dishSelect = document.querySelector('#dish');
const districtSelect = document.querySelector('#district');
const input = document.querySelector('#chat-input');
const reset = document.querySelector('#reset');
let activeSearch;
let lastSearch;

function element(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function message(text, user = false) {
  return conversation.appendChild(element('p', text, user ? 'bubble user' : 'bubble'));
}

function populate(select, placeholder, values) {
  const option = new Option(placeholder, '', true, true);
  option.disabled = true;
  select.add(option);
  for (const value of values) select.add(new Option(value, value));
}

function mapsLink(query) {
  const url = new URL('https://www.google.com/maps/search/');
  url.searchParams.set('api', '1');
  url.searchParams.set('query', query);
  return url.href;
}

function link(text, href) {
  const anchor = element('a', text, 'maps-link');
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  return anchor;
}

function renderResults(restaurants) {
  const list = element('ul', '', 'result-cards');
  for (const restaurant of restaurants.slice(0, 3)) {
    const card = list.appendChild(element('li', '', 'result-card'));
    card.append(
      element('h3', restaurant.name),
      element('p', restaurant.menu, 'result-menu'),
      element('p', restaurant.address),
      link('Google 지도에서 보기', mapsLink(`${restaurant.name} ${restaurant.address}`)),
      link('메뉴 출처', restaurant.source),
    );
  }
  conversation.append(list);
}

async function search(dish, district) {
  activeSearch?.controller.abort();
  activeSearch?.pending.remove();
  conversation.querySelector('.result-cards')?.remove();
  const controller = new AbortController();
  const pending = message(`${district}에서 ${dish} 식당을 찾고 있어요…`);
  activeSearch = { controller, pending };
  lastSearch = { dish, district };
  reset.hidden = false;
  try {
    const params = new URLSearchParams({ dish, district });
    const response = await fetch(`/api/restaurants?${params}`, { signal: controller.signal });
    const result = await response.json();
    if (controller.signal.aborted) return;
    if (!response.ok) {
      message(result.error || '검색에 문제가 생겼어요.');
    } else if (result.restaurants.length) {
      renderResults(result.restaurants);
    } else {
      message('주소와 메뉴가 확인된 식당을 찾지 못했어요.');
    }
  } catch {
    if (controller.signal.aborted) return;
    message('식당 목록을 불러오지 못했어요.');
  } finally {
    if (!controller.signal.aborted) {
      pending.remove();
      activeSearch = undefined;
      const fallback = element('p', '');
      fallback.append(link(`Google 지도에서 ${district} ${dish} 검색`, mapsLink(`서울 ${district} ${dish}`)));
      conversation.append(fallback);
    }
  }
}

populate(dishSelect, '메뉴 선택', dishes);
populate(districtSelect, '서울 지역 선택', districts);

filters.addEventListener('submit', event => {
  event.preventDefault();
  message(`${districtSelect.value}에서 ${dishSelect.value} 찾아줘`, true);
  search(dishSelect.value, districtSelect.value);
});

composer.addEventListener('submit', event => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  message(text, true);
  reset.hidden = false;

  const compact = text.replace(/\s+/g, '');
  const requestedDish = dishes.find(dish => compact.includes(dish));
  // Prefer longer district names so, for example, 성북구 cannot be read as 북구.
  const requestedDistrict = [...districts].sort((a, b) => b.length - a.length)
    .find(district => compact.includes(district));
  const requestedCuisine = Object.keys(cuisines).find(cuisine => compact.includes(cuisine));

  if (requestedDistrict) districtSelect.value = requestedDistrict;
  if (requestedDish) dishSelect.value = requestedDish;
  if (requestedCuisine && !requestedDish) {
    dishSelect.value = '';
    message(`${requestedCuisine} 메뉴 중 ${cuisines[requestedCuisine].dishes.join(', ')}에서 골라주세요.`);
    return;
  }
  if (!requestedDish && !requestedDistrict) {
    if (lastSearch && /^(다시|재검색)(해줘|해주세요)?[.!?]?$/.test(compact)) {
      search(lastSearch.dish, lastSearch.district);
      return;
    }
    message('메뉴나 서울 지역을 알려주세요. 예를 들어 “라멘으로 바꿔줘”, “종로구에서”, “다시”라고 할 수 있어요.');
    return;
  }
  if (dishSelect.value && districtSelect.value) {
    search(dishSelect.value, districtSelect.value);
  } else {
    message(dishSelect.value ? '서울 어느 구에서 찾을까요?' : '어떤 메뉴를 찾을까요?');
  }
});

function start() {
  activeSearch?.controller.abort();
  activeSearch = undefined;
  lastSearch = undefined;
  filters.reset();
  composer.reset();
  conversation.replaceChildren();
  reset.hidden = true;
  message('메뉴와 서울 지역을 골라주세요. 채팅으로도 찾을 수 있어요.');
}

reset.addEventListener('click', () => {
  start();
  dishSelect.focus();
});
start();
