import { menu, pages } from './site-content.js';

export const defaultBrandImage = '/media/logo.svg';

export const homeHero = {
  dark: true,
  kicker: '',
  title: ['휴대폰을 바꾸면', '매달 얼마를 낼까요?'],
  description: '기기값과 통신비를 나눠 보고, 공통지원금과 선택약정 중 내게 더 저렴한 쪽을 확인해 보세요.'
};

export const homePromises = [
  ['신뢰할 수 있는 상담', 'Handshake', 4],
  ['안심할 수 있는 서비스', 'ShieldCheck', 8],
  ['빠른 고객 지원', 'Headset', 7]
];

export const serviceCardTile = (slug, data, index) =>
  slug === 'rental' ? ([2, 1, 0, 3, 4, 8, 6, 7][index] ?? data.tile) :
  slug === 'business' ? [1, 7, 6, 2, 4, 0][index] :
  slug === 'insurance' ? [8, 7, 5, 8, 4][index] : data.tile;

export const heroSlot = slug => slug + '-hero';
export const cardSlot = (slug, index) => slug + '-card-' + (index + 1);

function hero(slug, group, data) {
  const fields = [
    ['kicker', '윗 문구', data.kicker, 100],
    ['headline', '제목 첫 줄', data.title[0], 160],
    ['subtitle', '제목 둘째 줄', data.title[1], 160],
    ['description', '설명', data.description, 1000]
  ];
  return {
    key: heroSlot(slug),
    group,
    label: slug === 'home' ? '기본 홈 배너' : '상단 배너',
    path: slug === 'home' ? '/' : '/' + slug,
    tile: data.tile,
    hero: data,
    image: slug === 'home' ? '/media/showroom.png' : '',
    mobile: true,
    fields
  };
}

export const appearanceSlots = [
  {key: 'logo', group: '공통', label: '헤더·푸터 로고', path: '/', image: defaultBrandImage},
  {key: 'favicon', group: '공통', label: '브라우저 탭 아이콘', path: '/', image: defaultBrandImage},
  hero('home', '홈', homeHero),
  ...homePromises.map(([label, , tile], index) => ({
    key: cardSlot('home', index), group: '홈', label, path: '/', tile,
    fields: [['title', '카드 제목', label, 160], ['description', '설명', '서비스에 맞는 조건과 이용 방법을 안내합니다.', 1000]]
  })),
  ...menu.flatMap(([slug, name]) => {
    const data = pages[slug];
    const slots = [hero(slug, name, data)];
    if (slug === 'about') slots.push({key: 'about-company', group: name, label: '회사 소개 사진', path: '/about', tile: 0});
    data.cards?.forEach(([label, , detail, secondary], index) => {
      slots.push({
        key: cardSlot(slug, index), group: name, label, path: '/' + slug,
        tile: serviceCardTile(slug, data, index), textOnly: slug === 'about',
        fields: [['title', '카드 제목', label, 160], ['description', '설명', detail, 1000], ['secondary', '추가 안내', secondary, 400]]
      });
    });
    return slots;
  })
];

export const appearanceSlotByKey = new Map(appearanceSlots.map(slot => [slot.key, slot]));

// Older photo-only saves also persisted all four default fields. Only migrate an exact
// match so custom copy and freely positioned banner layers still render as authored.
const previousHeroText = new Map([
  [homeHero, ['좋은 혜택이 모이는 곳', '휴대폰 구매, 고민 끝!', '혜택은 혜택소에서', '휴대폰부터 인터넷·TV, 가전렌탈, 홈·공간 서비스까지. 일상에 필요한 혜택을 한곳에서 살펴보세요.']],
  [pages.telecom, ['스마트한 통신 생활의 시작', '휴대폰 · 인터넷 · TV', '통신의 모든 것을 한곳에서!', '스마트폰부터 인터넷과 TV까지. 사용 패턴과 예산에 맞는 통신 조건을 비교해 보세요.']],
  [pages.rental, ['생활의 편리함을 더하다', '가전렌탈, 필요한 순간', '최적의 선택', '원하는 가전제품의 월 렌탈료, 관리 방식과 계약 조건을 상담으로 비교하세요.']],
  [pages.moving, ['새로운 시작을 더 편하게', '이사부터 정리, 청소까지', '생활의 모든 순간을 혜택소에서!', '이사와 홈케어에 필요한 서비스를 살펴보고 지역과 일정에 맞는 견적을 요청하세요.']],
  [pages.space, ['공간이 만드는 새로운 가능성', '일하는 공간, 사업의 시작', '공유오피스부터 인테리어까지', '일하는 공간이 필요한 개인과 기업, 창업을 준비하는 분께 맞는 공간 서비스를 연결합니다.']],
  [pages.mobility, ['당신의 새로운 이동 라이프', '장기렌트·리스도', '혜택소와 함께!', '개인부터 사업자까지. 이용 기간과 예산에 맞춰 차량과 제휴사의 조건을 비교하세요.']],
  [pages.business, ['사업의 시작부터, 더 큰 성장을 위해', '사업에 필요한 모든 솔루션', '혜택소 사업자 서비스', '통신부터 사무환경, 인테리어까지. 사업장에 필요한 서비스를 한 번에 상담하세요.']],
  [pages.franchise, ['좋은 사람이, 좋은 공간을 만듭니다.', '성공이 가까워지는 선택', '혜택소 가맹안내', '가맹 준비부터 운영까지 필요한 내용을 상담으로 확인하세요.']],
  [pages.support, ['언제나, 고객과 함께', '궁금한 점이 있으신가요?', '혜택소 고객센터가 함께합니다.', '상담 진행 상태를 확인하거나 자주 묻는 질문에서 필요한 내용을 찾아보세요.']],
  [pages.insurance, ['당신의 삶을 지키는 든든한 파트너', '보험도 혜택소에서', '쉽고, 정확하게 살펴보세요!', '생활에 필요한 보험의 주요 보장 항목과 종류별 차이를 알아보세요.']]
]);

export function heroAppearance(data, values = {}) {
  const previous = previousHeroText.get(data);
  if (previous && !Array.isArray(values.layers) &&
      ['kicker','headline','subtitle','description'].every((field,i)=>values[field]===previous[i])) {
    return {...data};
  }
  return {
    ...data,
    kicker: values.kicker ?? data.kicker,
    title: [values.headline ?? data.title[0], values.subtitle ?? data.title[1]],
    description: values.description ?? data.description,
    layers: values.layers
  };
}
