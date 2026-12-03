import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, Star } from 'lucide-react';
import { isPublicPhone } from '../../../shared/quote.js';
import { hasPrice, won } from '../services/money.js';

export const highlightSlots = [
  ['limited', '한정 혜택', '지금 받을 수 있는 통신사별 혜택을 확인해 보세요.'],
  ['recommended', '추천 휴대폰', '요금제에 따라 달라지는 월 납부액을 비교해 보세요.']
];

// The catalog owns pricing and visibility. Slot settings own the order and copy.
export function visibleHighlights(slots, catalog) {
  const result = [];
  for (const [key] of highlightSlots) {
    const entry = slots.find((item) => item.slot === key);
    if (!entry || !isPublicPhone(entry) || result.some((item) => item.id === entry.id)) continue;
    const phone = catalog.find((item) => item.id === entry.id);
    if (!phone || Number(phone.closed) || !isPublicPhone(phone)) continue;
    result.push({ ...entry, ...phone, image: phone.image || entry.image });
  }
  return result;
}

export function PhoneImage({ phone, className = 'home-phone-image' }) {
  const [failed, setFailed] = useState(() => new Set());
  const image = [phone.image, ...(phone.color_images || [])]
    .map((url) => url?.trim())
    .find((url) => url && !failed.has(url));
  const placeholder = /폴드|fold/i.test(phone.name)
    ? '/media/catalog-fold.svg'
    : '/media/catalog-phone.svg';
  return (
    <span className={className}>
      <img
        src={image || placeholder}
        alt=""
        loading="lazy"
        decoding="async"
        onError={image ? () => setFailed((previous) => new Set(previous).add(image)) : undefined}
      />
      {!image && <span>예시 이미지</span>}
    </span>
  );
}

export function HighlightBadge({ slot }) {
  const Symbol = slot === 'limited' ? Clock3 : Star;
  return (
    <span className={'pick-badge ' + slot}>
      <Symbol size={14} aria-hidden="true" />
      {highlightSlots.find(([key]) => key === slot)[1]}
    </span>
  );
}

function ShowcaseCard({ phone, preview }) {
  const [, , fallback] = highlightSlots.find(([key]) => key === phone.slot);
  const months = hasPrice(phone.monthly_by_term?.[24]) ? 24 : 36;
  const monthly = phone.monthly_by_term?.[months] ?? phone.monthly_from;
  const priced = hasPrice(monthly);
  const href = '/phones/' + encodeURIComponent(phone.id) + (priced ? '?months=' + months : '');
  const capacities = phone.capacities?.map((row) => row.name).filter(Boolean) || [];
  const Card = preview ? 'article' : Link;
  return (
    <Card className={'phone-pick ' + phone.slot} {...(preview ? {} : { to: href })}>
      <div className="pick-body">
        <div className="pick-copy">
          <div className="pick-top">
            <HighlightBadge slot={phone.slot} />
            <span>{phone.manufacturer}</span>
          </div>
          <h3>{phone.name}</h3>
          <p>{phone.tagline?.trim() || fallback}</p>
          <div className="pick-pricing">
            {hasPrice(phone.price) && (
              <div>
                출고가{' '}
                <b>
                  {won(phone.price)}
                  {capacities.length > 1 ? '부터' : ''}
                </b>
              </div>
            )}
            {priced ? (
              <>
                <div className="pick-monthly">
                  월 최저 예상액 <strong>{won(monthly)}</strong>
                </div>
                <small>{months}개월 할부 기준 · 할부 이자 제외</small>
              </>
            ) : (
              <strong>맞춤 견적 확인</strong>
            )}
          </div>
          <span className="pick-cta">
            내 조건으로 견적 보기 <ArrowRight size={17} aria-hidden="true" />
          </span>
        </div>
        <div className="pick-visual">
          <PhoneImage key={phone.id} phone={phone} className="pick-image" />
          {capacities.length > 0 && <small>{capacities.join(' · ')}</small>}
        </div>
      </div>
    </Card>
  );
}

export default function PhoneShowcase({ phones, preview = false }) {
  if (!phones.length) return null;
  return (
    <div className="phone-picks">
      <div className={'pick-grid' + (phones.length === 1 ? ' single' : '')}>
        {phones.map((phone) => (
          <ShowcaseCard key={phone.slot} phone={phone} preview={preview} />
        ))}
      </div>
    </div>
  );
}
