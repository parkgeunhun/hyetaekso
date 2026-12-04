/// <reference types="vite/client" />
// @ts-check
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Heart,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X
} from 'lucide-react';
import { Breadcrumb, Modal, Status } from '../components/common.jsx';
import { useResource } from '../hooks/data.js';
import { hasPrice, won } from '../services/money.js';
import { isPublicPhone } from '../../../shared/quote.js';
import { phoneSwatch } from './phone-colors.js';
import './phone-catalog.css';

const sortLabels = {
  display: '기본 순서',
  price: '출고가 낮은 순',
  highest: '출고가 높은 순',
  name: '모델명 순'
};
const priceBands = [
  ['under50', '50만원 미만', 0, 500000],
  ['50', '50만~100만원', 500000, 1000000],
  ['100', '100만~150만원', 1000000, 1500000],
  ['150', '150만~200만원', 1500000, 2000000],
  ['200', '200만원 이상', 2000000, Infinity]
];
const states = { regular: '일반 상품', closed: '상담 마감' };
const stateOf = (item) => (item.closed ? 'closed' : 'regular');
const favoritesKey = 'hyetaekso-favorite-phones';
const detailUrl = (item, months) => '/phones/' + encodeURIComponent(item.id) + '?months=' + months;

function readFavorites() {
  try {
    const ids = JSON.parse(localStorage.getItem(favoritesKey) || '[]');
    if (Array.isArray(ids)) return new Set(ids.filter((id) => typeof id === 'string'));
  } catch {
    /* Private browsing may disable storage. */
  }
  return new Set();
}

function toggle(set, id) {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

function EmptyCatalog({ months, items, filtered, onReset, composing }) {
  /** @type {import('../hooks/data.js').Resource<{id: string, name: string}[]>} */
  const popular = useResource(!composing && filtered && items.length ? '/popular-phones' : null);
  const ranked = (popular.data ?? []).filter(
    (row) => isPublicPhone(row) && items.some((item) => item.id === row.id)
  );
  const alternatives = ranked.length
    ? ranked
    : popular.loading
      ? []
      : items.filter((item) => !item.closed && !item.sample).slice(0, 3);
  return (
    <div className="catalog-empty">
      <h3>{filtered ? '조건에 맞는 모델이 없습니다.' : '공개된 휴대폰을 준비하고 있습니다.'}</h3>
      {filtered && (
        <>
          <button type="button" className="btn" onClick={onReset}>
            모든 모델 보기
          </button>
          {alternatives.length > 0 && (
            <div>
              <p>{ranked.length ? '최근 30일간 많이 본 모델' : '다른 모델 살펴보기'}</p>
              <ul>
                {alternatives.map((item) => (
                  <li key={item.id}>
                    <Link to={detailUrl(item, months)}>{item.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Measure only transparent margins. The original file and aspect ratio stay intact.
/** @param {HTMLImageElement} image */
function fitCatalogPhoto(image) {
  if (!image.naturalWidth || !image.naturalHeight || !CSS.supports('width', '1cqw')) return;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  let pixels;
  try {
    ctx.drawImage(image, 0, 0, size, size);
    pixels = ctx.getImageData(0, 0, size, size).data;
  } catch {
    // External photos may prohibit pixel reads. Keep the standard contain layout.
    return;
  }
  let left = size,
    top = size,
    right = 0,
    bottom = 0;
  for (let i = 0; i < size * size; i++) {
    if (pixels[i * 4 + 3] < 16) continue;
    const x = i % size,
      y = Math.floor(i / size);
    left = Math.min(left, x);
    right = Math.max(right, x + 1);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y + 1);
  }
  const w = right - left,
    h = bottom - top;
  if (w <= 0 || h <= 0 || (w === size && h === size)) return;
  // Leave a small safety margin around the silhouette, including pens and hinges.
  const ratio = image.naturalWidth / image.naturalHeight;
  const fitWidth = (100 * size) / Math.max(w + 4, size / 3);
  const fitHeight = (100 * size * ratio) / Math.max(h + 4, size / 3);
  image.style.width = `min(${fitWidth}cqw, ${fitHeight}cqh)`;
  image.style.height = 'auto';
  image.style.setProperty('--photo-x', `${(-50 * (left + right)) / size}%`);
  image.style.setProperty('--photo-y', `${(-50 * (top + bottom)) / size}%`);
}

function PhoneImage({ item, catalog = false }) {
  const [failed, setFailed] = useState(false);
  return item.image && !failed ? (
    <img
      key={item.image}
      src={item.image}
      alt=""
      loading="lazy"
      decoding="async"
      onLoad={catalog ? (event) => fitCatalogPhoto(event.currentTarget) : undefined}
      onError={() => setFailed(true)}
    />
  ) : (
    <span className="catalog-missing">
      <img
        src={/폴드|fold/i.test(item.name) ? '/media/catalog-fold.svg' : '/media/catalog-phone.svg'}
        alt=""
      />
      <small>예시 이미지</small>
    </span>
  );
}

function CatalogCard({ months, item, favorite, onFavorite, compared, limit, onCompare }) {
  const state = stateOf(item),
    colors = item.colors ?? [],
    capacities = item.capacities ?? [];
  const displayName = item.name;
  const monthly = item.monthly_by_term?.[months] ?? (months === 36 ? item.monthly_from : null);
  const suffix = capacities.length === 1 ? ' ' + capacities[0].name : '';
  const title =
    suffix && displayName.length > suffix.length && displayName.endsWith(suffix)
      ? displayName.slice(0, -suffix.length)
      : displayName;
  return (
    <article className="model-tile">
      <Link className="catalog-card" to={detailUrl(item, months)}>
        <div className="model-visual">
          <span className={'model-tag ' + state}>
            {state === 'regular' ? item.manufacturer : states[state]}
          </span>
          <div className="model-picture">
            <PhoneImage item={item} catalog />
          </div>
        </div>
        <div className="model-copy">
          <h3>{title}</h3>
          <div className="model-specs">
            {colors.length > 0 && (
              <span
                className="model-colors"
                title={colors.join(' · ')}
                aria-label={'색상 ' + colors.join(', ')}
                role="img"
              >
                {colors.slice(0, 5).map((color) => {
                  const swatch = phoneSwatch(color);
                  return swatch ? (
                    <i
                      aria-hidden="true"
                      key={color}
                      title={color}
                      style={{ backgroundColor: swatch }}
                    />
                  ) : (
                    <span key={color}>{color}</span>
                  );
                })}
                {colors.length > 5 && <span>+{colors.length - 5}</span>}
              </span>
            )}
            {capacities.length > 0 && <span>{capacities.map((c) => c.name).join(' · ')}</span>}
          </div>
          <div className="model-price">
            <span>출고가</span>
            <strong>
              {hasPrice(item.price) ? (
                <>
                  {won(item.price)}
                  {capacities.length !== 1 && <small>부터</small>}
                </>
              ) : (
                '상담 문의'
              )}
            </strong>
          </div>
          <div className="model-monthly">
            <div className="model-price">
              <span>월 최저</span>
              <strong>
                {hasPrice(monthly) ? (
                  <>
                    {won(monthly)}
                    <small>부터</small>
                  </>
                ) : (
                  '상담 문의'
                )}
              </strong>
            </div>
            <small className="model-monthly-note">
              <span>{months}개월 할부 · 이자 제외</span>
              <span>통신사별 상이</span>
            </small>
          </div>
          <span className="model-detail-link">
            조건 선택하기
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </div>
      </Link>
      <button
        type="button"
        className="model-favorite"
        aria-label={displayName + ' 찜하기'}
        aria-pressed={favorite}
        onClick={onFavorite}
      >
        <Heart
          size={20}
          strokeWidth={1.8}
          fill={favorite ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
      </button>
      <label className="model-compare">
        <input
          type="checkbox"
          aria-label={displayName + ' 비교하기'}
          checked={compared}
          disabled={!compared && limit}
          onChange={onCompare}
        />
        <span>
          비교<span>하기</span>
        </span>
      </label>
    </article>
  );
}

function FilterPanel({ groups, chosen, change, savedCount }) {
  return (
    <div className="model-filter-body">
      <label className="model-saved">
        <Heart size={17} aria-hidden="true" />
        찜한 모델만 보기 <span>{savedCount}</span>
        <input
          type="checkbox"
          checked={chosen('saved', '1')}
          onChange={() => change('saved', '1')}
          aria-label="찜한 모델만 보기"
        />
      </label>
      {groups.map(
        ({ key, label, options }) =>
          options.length > 0 && (
            <details key={key} open>
              <summary>
                {label}
                <ChevronDown size={18} aria-hidden="true" />
              </summary>
              <div className="model-choices">
                {options.map(([value, name]) => (
                  <label key={value}>
                    <input
                      type="checkbox"
                      checked={chosen(key, value)}
                      onChange={() => change(key, value)}
                    />
                    {name}
                  </label>
                ))}
              </div>
            </details>
          )
      )}
    </div>
  );
}

function Comparison({ months, items, clear }) {
  const [open, setOpen] = useState(false);
  /** @type {[string,(item:import('../../../shared/quote.js').CatalogItem)=>import('react').ReactNode][]} */
  const fields = [
    ['제조사', (item) => item.manufacturer],
    [
      '용량별 출고가',
      (item) =>
        item.capacities?.length
          ? item.capacities.map((c) => (
              <div key={c.name}>
                {c.name} · {won(c.price)}
              </div>
            ))
          : won(item.price)
    ],
    ['색상', (item) => item.colors?.join(' · ') || '미등록'],
    ['상품 상태', (item) => states[stateOf(item)]]
  ];
  return (
    <>
      <div className="model-compare-tray">
        <span role="status">
          비교 <b>{items.length}</b> / 3
        </span>
        <button type="button" onClick={clear}>
          선택 해제
        </button>
        <button
          type="button"
          className="btn primary"
          onClick={() => setOpen(true)}
          disabled={items.length < 2}
        >
          비교하기
        </button>
      </div>
      {open && (
        <Modal title="휴대폰 비교" className="model-compare-dialog" onClose={() => setOpen(false)}>
          <div className="model-compare-scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">모델</th>
                  {items.map((item) => (
                    <th scope="col" key={item.id}>
                      <Link to={detailUrl(item, months)}>
                        <PhoneImage item={item} />
                        {item.name}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fields.map(([label, read]) => (
                  <tr key={label}>
                    <th scope="row">{label}</th>
                    {items.map((item) => (
                      <td key={item.id}>{read(item)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Modal>
      )}
    </>
  );
}

export default function Catalog() {
  /** @type {import('../hooks/data.js').Resource<import('../../../shared/quote.js').PhoneCatalog>} */
  const resource = useResource('/products');
  const [params, setParams] = useSearchParams();
  const [collapsed, setCollapsed] = useState(false),
    [drawer, setDrawer] = useState(false);
  const [favorites, setFavorites] = useState(readFavorites),
    [compare, setCompare] = useState(() => new Set());
  const mobileButton = useRef(/** @type {HTMLButtonElement|null} */ (null));
  const months = params.get('months') === '36' ? 36 : 24;
  const items = useMemo(() => (resource.data?.items ?? []).filter(isPublicPhone), [resource.data]);
  const categories = (resource.data?.categories ?? []).filter(isPublicPhone);
  const urlName = params.get('name') || '',
    sort = params.get('sort') || 'display';
  // Router transitions can lag behind the IME. Never write a previous syllable
  // back into the input while the browser is composing the next one.
  const [searchText, setSearchText] = useState(urlName);
  const composing = useRef(false);
  const name = useDeferredValue(searchText);
  useEffect(() => {
    const current = new URLSearchParams(window.location.search).get('name') || '';
    if (!composing.current && urlName === current) setSearchText(urlName);
  }, [urlName]);

  function updateSearch(value, isComposing) {
    setSearchText(value);
    if (!isComposing) change('name', value, false);
  }
  const manufacturers = [
    ...new Map(
      items
        .filter((item) => item.manufacturer_id)
        .map((item) => [item.manufacturer_id, item.manufacturer])
    )
  ];
  const groups = [
    { key: 'manufacturer', label: '제조사', options: manufacturers },
    {
      key: 'price',
      label: '출고가',
      options: priceBands.map(([key, label]) => [String(key), String(label)])
    },
    { key: 'category', label: '카테고리', options: categories.map((c) => [c.id, c.name]) },
    { key: 'state', label: '상품 상태', options: Object.entries(states) }
  ];
  const selected = (key) => [...new Set(params.getAll(key).filter(Boolean))];
  const chosen = (key, value) => params.getAll(key).includes(value);
  function change(key, value, multiple = true) {
    // A second input can arrive before the previous router transition renders.
    const next = new URLSearchParams(window.location.search);
    if (key === 'name' && (next.get(key) || '') === value) return;
    const current = next.getAll(key).filter(Boolean);
    next.delete(key);
    if (multiple) {
      for (const entry of toggle(current, value)) next.append(key, entry);
    } else if (value && (key !== 'sort' || value !== 'display')) next.set(key, value);
    setParams(next, { replace: true, preventScrollReset: true });
  }
  function reset() {
    setSearchText('');
    const next = new URLSearchParams(window.location.search);
    for (const key of ['name', 'sort', 'saved', ...groups.map((group) => group.key)])
      next.delete(key);
    setParams(next, { replace: true, preventScrollReset: true });
  }
  function save(id) {
    const next = toggle(favorites, id);
    setFavorites(next);
    try {
      localStorage.setItem(favoritesKey, JSON.stringify([...next]));
    } catch {
      /* Keep the current selection in memory. */
    }
  }
  function closeDrawer() {
    setDrawer(false);
    requestAnimationFrame(() => mobileButton.current?.focus({ preventScroll: true }));
  }
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 861px)');
    const onResize = () => {
      if (wide.matches) setDrawer(false);
    };
    wide.addEventListener('change', onResize);
    return () => wide.removeEventListener('change', onResize);
  }, []);

  const rows = useMemo(() => {
    const search = name.trim().toLowerCase(),
      data = resource.data;
    const makers = params.getAll('manufacturer').filter(Boolean),
      states = params.getAll('state').filter(Boolean);
    const categories = params.getAll('category').filter(Boolean),
      prices = params.getAll('price').filter(Boolean);
    const members = new Set(
      data?.links.filter((row) => categories.includes(row.category_id)).map((row) => row.product_id)
    );
    const bands = priceBands.filter(([key]) => prices.includes(String(key)));
    const matching = items.filter(
      (item) =>
        (!params.has('saved', '1') || favorites.has(item.id)) &&
        (!makers.length || makers.includes(item.manufacturer_id)) &&
        (!categories.length || members.has(item.id)) &&
        (!states.length || states.includes(stateOf(item))) &&
        (!prices.length ||
          (hasPrice(item.price) &&
            bands.some(
              ([, , from, to]) =>
                Number(item.price) >= Number(from) && Number(item.price) < Number(to)
            ))) &&
        item.name.toLowerCase().includes(search)
    );
    if (sort === 'price' || sort === 'highest') {
      const direction = sort === 'price' ? 1 : -1;
      const price = (item) => (hasPrice(item.price) ? Number(item.price) * direction : Infinity);
      matching.sort((a, b) => price(a) - price(b));
    }
    if (sort === 'name') matching.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
    return matching;
  }, [resource.data, items, params, name, sort, favorites]);

  const chips = groups.flatMap((group) =>
    selected(group.key).map((value) => ({
      key: group.key,
      value,
      label: group.label + ' ' + (group.options.find((option) => option[0] === value)?.[1] || value)
    }))
  );
  if (chosen('saved', '1')) chips.push({ key: 'saved', value: '1', label: '찜한 모델' });
  const filterCount = chips.length;
  if (name) chips.unshift({ key: 'name', label: '검색어 ' + name, value: name });
  if (sort !== 'display')
    chips.push({ key: 'sort', label: '정렬 ' + (sortLabels[sort] || sort), value: sort });
  const filtered = chips.length > 0;
  const panel = (
    <FilterPanel
      groups={groups}
      chosen={chosen}
      change={change}
      savedCount={items.filter((item) => favorites.has(item.id)).length}
    />
  );
  const resetButton = (
    <button
      type="button"
      className="model-reset"
      aria-label="검색 조건 초기화"
      disabled={!filtered}
      onClick={reset}
    >
      <RotateCcw size={16} aria-hidden="true" />
      초기화
    </button>
  );

  return (
    <>
      <Breadcrumb title="휴대폰" />
      <section className="wrap phone-catalog" aria-labelledby="model-list-title">
        <header className="model-toolbar">
          <div className="model-heading">
            <h2 id="model-list-title">휴대폰 전체 모델</h2>
            {resource.data && (
              <span role="status" aria-live="polite">
                {rows.length}개
              </span>
            )}
          </div>
          <div className="catalog-term" role="group" aria-label="월 최저 금액 할부 기준">
            {[24, 36].map((term) => (
              <button
                key={term}
                type="button"
                aria-label={term + '개월 기준'}
                aria-pressed={months === term}
                onClick={() => change('months', term === 24 ? '' : String(term), false)}
              >
                {term}개월<span> 기준</span>
              </button>
            ))}
          </div>
          <label className="model-search">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              aria-label="모델 검색"
              placeholder="모델명 검색"
              value={searchText}
              onCompositionStart={() => {
                composing.current = true;
              }}
              onCompositionEnd={(e) => {
                composing.current = false;
                updateSearch(e.currentTarget.value, false);
              }}
              onChange={(e) =>
                updateSearch(
                  e.currentTarget.value,
                  composing.current ||
                    (e.nativeEvent instanceof InputEvent && e.nativeEvent.isComposing)
                )
              }
            />
          </label>
          <div className="model-tools">
            <button
              type="button"
              className="model-toggle"
              aria-expanded={!collapsed}
              aria-controls="model-filters"
              onClick={() => setCollapsed(!collapsed)}
            >
              <SlidersHorizontal size={17} aria-hidden="true" />
              필터 {collapsed ? '펼치기' : '접기'}
            </button>
            <button
              type="button"
              className="model-mobile-toggle"
              aria-haspopup="dialog"
              ref={mobileButton}
              onClick={() => setDrawer(true)}
            >
              <SlidersHorizontal size={17} aria-hidden="true" />
              필터{filterCount > 0 && ' ' + filterCount}
            </button>
            {resetButton}
            <select
              aria-label="정렬"
              value={sort}
              onChange={(e) => change('sort', e.target.value, false)}
            >
              {Object.entries(sortLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </header>
        {filtered && (
          <ul className="filter-chips" aria-label="적용한 검색 조건">
            {chips.map(({ key, value, label }) => (
              <li key={key + ':' + value}>
                <button
                  type="button"
                  aria-label={label + ' 해제'}
                  onClick={() => {
                    if (key === 'name') updateSearch('', false);
                    else if (key === 'sort') change(key, '', false);
                    else change(key, value);
                  }}
                >
                  {label}
                  <X size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className={'model-layout' + (collapsed ? ' is-wide' : '')}>
          <aside id="model-filters" aria-label="휴대폰 필터" hidden={collapsed}>
            {panel}
          </aside>
          <div className="catalog-results">
            <Status resource={resource} skeleton />
            <div className="model-grid">
              {rows.map((item) => (
                <CatalogCard
                  months={months}
                  key={item.id}
                  item={item}
                  favorite={favorites.has(item.id)}
                  onFavorite={() => save(item.id)}
                  compared={compare.has(item.id)}
                  limit={compare.size >= 3}
                  onCompare={() => setCompare(toggle(compare, item.id))}
                />
              ))}
            </div>
            {resource.data && !rows.length && (
              <EmptyCatalog
                months={months}
                items={items}
                filtered={filtered}
                onReset={reset}
                composing={name !== urlName}
              />
            )}
          </div>
        </div>
        {drawer && (
          <Modal title="휴대폰 필터" className="model-drawer" onClose={closeDrawer}>
            {panel}
            <footer>
              {resetButton}
              <button type="button" className="btn primary" onClick={closeDrawer}>
                {rows.length}개 모델 보기
              </button>
            </footer>
          </Modal>
        )}
        {compare.size > 0 && (
          <Comparison
            months={months}
            items={items.filter((item) => compare.has(item.id))}
            clear={() => setCompare(new Set())}
          />
        )}
      </section>
    </>
  );
}
