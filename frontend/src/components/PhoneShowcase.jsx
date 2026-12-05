import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { fitPhonePhoto } from './fitPhonePhoto.js';
import { phoneSwatch } from '../pages/phone-colors.js';
import { isPublicPhone } from '../../../shared/quote.js';
import { hasPrice, won } from '../services/money.js';

export const highlightSlots = [
  ['limited', '한정 혜택', '예: 이번 주 번호이동 혜택'],
  ['recommended', '추천 휴대폰', '예: 가볍고 한 손에 들어오는 모델']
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
        key={image || placeholder}
        src={image || placeholder}
        onLoad={
          image && className === 'home-phone-image'
            ? (event) => fitPhonePhoto(event.currentTarget)
            : undefined
        }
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
  return (
    <span className={'pick-badge ' + slot}>{highlightSlots.find(([key]) => key === slot)[1]}</span>
  );
}

function ShowcaseCard({ phone, preview }) {
  const months = hasPrice(phone.monthly_by_term?.[24]) ? 24 : 36;
  const monthly = phone.monthly_by_term?.[months] ?? phone.monthly_from;
  const priced = hasPrice(monthly);
  const href = '/phones/' + encodeURIComponent(phone.id) + (priced ? '?months=' + months : '');
  const capacities = phone.capacities?.map((row) => row.name).filter(Boolean) || [];
  const colors = phone.colors?.filter((name) => phoneSwatch(name)) || [];
  const tagline = phone.tagline?.trim();
  const Card = preview ? 'article' : Link;
  return (
    <Card className={'phone-pick ' + phone.slot} {...(preview ? {} : { to: href })}>
      <div className="pick-body">
        <div className="pick-copy">
          <div className="pick-top">
            <HighlightBadge slot={phone.slot} />
            {phone.manufacturer && <span>{phone.manufacturer}</span>}
          </div>
          <h3>{phone.name}</h3>
          {capacities.length > 0 && <span className="pick-storage">{capacities.join(' · ')}</span>}
          {tagline && <p>{tagline}</p>}
          <div className="pick-pricing">
            {priced && (
              <div className="pick-monthly">
                월 <strong>{won(monthly)}</strong>부터
              </div>
            )}
            {hasPrice(phone.price) && (
              <div>
                출고가 {won(phone.price)}
                {capacities.length > 1 ? '부터' : ''}
              </div>
            )}
            {priced && <small>{months}개월 할부 예상액 · 이자 제외</small>}
          </div>
          <span className="pick-cta">
            {priced ? '견적 보기' : '맞춤 견적 확인'}
            <ChevronRight size={16} aria-hidden="true" />
          </span>
        </div>
        <div className="pick-visual">
          <PhoneImage key={phone.id} phone={phone} className="pick-image" />
          {colors.length > 0 && (
            <span className="pick-colors" role="img" aria-label={'색상 ' + colors.join(', ')}>
              {colors.map((name) => (
                <i key={name} title={name} style={{ backgroundColor: phoneSwatch(name) }} />
              ))}
            </span>
          )}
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
