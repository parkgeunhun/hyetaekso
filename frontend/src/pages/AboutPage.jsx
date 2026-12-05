import { ArrowRight, Phone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { bannerLineBreaks, defaultHeroLayers } from '../../../shared/banner-text.js';
import { companyDocuments } from '../../../shared/company-documents.js';
import { customerServices } from '../../../shared/navigation.js';
import { cardSlot } from '../../../shared/site-appearance.js';
import { Hero } from '../components/common.jsx';
import { ConsultationLink } from '../components/ConsultationLink.jsx';
import { FormattedText, RichText } from '../components/RichText.jsx';
import { useSite } from '../layouts/SiteLayout.jsx';
import { pages } from './content.js';
import './about.css';

// Saving the original banner photo also saved a copy of the default text and its coordinates.
const originalBanner = {
  kicker: '좋은 혜택이 모이는 곳',
  title: ['혜택소', '를 소개합니다'],
  description: '통신을 시작으로 생활에 필요한 서비스를 한곳에서 연결하는 라이프 혜택 플랫폼입니다.'
};

function hasDefaultLayout(layers, banner) {
  if (!Array.isArray(layers)) return true;
  const defaults = defaultHeroLayers(banner);
  return (
    layers.length === defaults.length &&
    layers.every(
      (layer, i) =>
        Object.keys(layer).length === Object.keys(defaults[i]).length &&
        Object.entries(defaults[i]).every(([field, value]) => layer[field] === value)
    )
  );
}

function Introduction({ data, visual }) {
  const original =
    data.kicker === originalBanner.kicker &&
    data.title.every((line, i) => line === originalBanner.title[i]) &&
    data.description === originalBanner.description;
  if (!hasDefaultLayout(data.layers, data)) {
    return <Hero data={data} image={visual?.image || visual?.mobile} />;
  }
  const { kicker, title, description } = original ? pages.about : data;
  return (
    <header className="about-lead">
      <div>
        {kicker && <p className="preserve">{bannerLineBreaks(kicker)}</p>}
        <h1 className="preserve">
          {title.filter(Boolean).map(bannerLineBreaks).join('\n') || '혜택소 소개'}
        </h1>
        {description && <p className="preserve">{bannerLineBreaks(description)}</p>}
        <ConsultationLink className="about-action" service="고객문의">
          상담 신청하기 <ArrowRight aria-hidden="true" size={19} />
        </ConsultationLink>
      </div>
      <picture>
        {visual?.mobile && <source media="(max-width: 700px)" srcSet={visual.mobile} />}
        <img src={visual?.image || visual?.mobile || '/media/service-showroom/about.webp'} alt="" />
      </picture>
    </header>
  );
}

function AboutServices({ data }) {
  const { appearance, navigation, settings } = useSite();
  const services = customerServices(navigation);
  return (
    <section className="about-section">
      <div>
        <h2>{data.section}</h2>
        {settings.phone && (
          <a className="about-phone" href={'tel:' + settings.phone.replace(/[^+\d]/g, '')}>
            <Phone aria-hidden="true" size={17} /> {settings.phone}
          </a>
        )}
        {settings.hours && <p>{settings.hours}</p>}
      </div>
      <ul className="about-services">
        {data.cards.map(([name, , detail, , path], index) => {
          const card = appearance?.[cardSlot('about', index)];
          const service = services.find((item) => '/' + item.slug === path);
          const custom = card?.title != null && card.title !== name;
          if (!custom && !service && path !== '/phones') return null;
          const title = custom ? card.title : (service?.label ?? name);
          return (
            <li key={path}>
              <h3>
                {custom ? (
                  title
                ) : (
                  <Link to={path}>
                    {title}
                    <ArrowRight size={18} aria-hidden="true" />
                  </Link>
                )}
              </h3>
              <div>
                <FormattedText text={card?.description ?? detail} minHeading={4} />
                {card?.secondary && <FormattedText text={card.secondary} minHeading={4} />}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Company() {
  const { settings, appearance } = useSite();
  const image = appearance?.['about-company']?.image;
  const intro =
    settings.about_intro?.trim() !== companyDocuments.about_intro ? settings.about_intro : null;
  const info = [
    ['상호', settings.company],
    ['대표자', settings.representative],
    ['사업자등록번호', settings.registration],
    ['주소', settings.address],
    ['이메일', settings.email && <a href={'mailto:' + settings.email}>{settings.email}</a>]
  ].filter(([, value]) => value);
  return (
    <>
      {(intro || image) && (
        <section className="about-section">
          <h2>{settings.about_title || '기업 소개'}</h2>
          <div>
            {image && <img className="about-company-photo" loading="lazy" src={image} alt="" />}
            {intro && <RichText text={intro} minHeading={3} />}
          </div>
        </section>
      )}
      <section className="about-section">
        <h2>{settings.about_info_title || '회사 정보'}</h2>
        <div>
          <dl className="about-facts">
            {info.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <ConsultationLink className="about-action" service="제휴·입점">
            제휴·입점 문의 <ArrowRight aria-hidden="true" size={18} />
          </ConsultationLink>
        </div>
      </section>
    </>
  );
}

export default function AboutPage({ data, visual }) {
  return (
    <div className="wrap about-page">
      <Introduction data={data} visual={visual} />
      <AboutServices data={data} />
      <Company />
    </div>
  );
}
