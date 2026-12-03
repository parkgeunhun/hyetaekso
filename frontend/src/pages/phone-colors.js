// Approximate swatches only. Keep the manufacturer's full colour name on the button.
const swatches = new Map(Object.entries({
  블랙: '#242733', 그라파이트: '#585a60', 실버: '#d4d8df', 화이트: '#fff',
  블루: '#7597ca', 라벤더: '#c8aedf', 핑크: '#f4bbca', 그린: '#91b3a4',
  네이비: '#2e4363', 골드: '#dfc6a2', 퍼플: '#9f85c5', 민트: '#a5dbcc',
  그레이: '#a5a7a9', 크림: '#f7edd6', 바이올렛: '#8879af', 아이스블루: '#c4def1',
  실버블루: '#acbed5', 화이트실버: '#e9ebef', 제트블랙: '#18181b', 차콜: '#42454a',
  옐로우: '#f6d979', 옐로: '#f6d979', 코랄레드: '#ec655b', 블루베리: '#64759d',
  피스타치오: '#d1dfb3', '나이트 스카이': '#273445', 글레이셔: '#d9e3ea',
  버건디: '#713946', 오렌지: '#eb7839', '딥 블루': '#304369', 세이지: '#acbbaa',
  내추럴: '#b7afa4', 데저트: '#d7bca5', 틸: '#559da5', 울트라마린: '#6576d4',
  '(PRODUCT)RED': '#bd1732', 스타라이트: '#f7f1e7', 미드나이트: '#292f3d', 미드나잇: '#292f3d',
  레드: '#c42c36', 스카이블루: '#9dc8ed', 라임: '#cee2a3', 베이지: '#e5d8c2',
  스페이스그레이: '#696c70', 스페이스블랙: '#353638', 로즈골드: '#e5b7ae',
  내추럴티타늄: '#b7afa4', 티타늄블랙: '#343538', 티타늄화이트: '#efece6'
}));

/** @param {string} name */
export function phoneSwatch(name) {
  const full = name.trim().replace(/\s+/g, ' ');
  const key = full.replace(/^(티타늄|어썸) | (티타늄|쉐도우)$/g, '');
  return swatches.get(full.replaceAll(' ', '')) ?? swatches.get(key) ??
    swatches.get(key.replaceAll(' ', '')) ?? swatches.get(key.split(' ').at(-1) ?? '');
}
