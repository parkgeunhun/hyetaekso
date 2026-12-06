import { isPublicPhone } from '../../../shared/quote.js';
import FaqBrowser from '../components/FaqBrowser.jsx';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { pages, boardTitles } from './content.js';
import FaqTitle from '../components/FaqTitle.jsx';
import {
  Hero,
  Breadcrumb,
  Section,
  Callout,
  Art,
  Icon,
  Status,
  Modal
} from '../components/common.jsx';
import AboutPage from './AboutPage.jsx';
import './storefront.css';
import ServiceModelList from './ServiceModelList.jsx';
import { useSite } from '../layouts/SiteLayout.jsx';
import { usePublicContent, useResource } from '../hooks/data.js';
import { kakaoChannel } from '../components/SocialChannels.jsx';
import {
  ArrowUpRight,
  ChevronDown,
  Headset,
  Mail,
  Megaphone,
  MessageCircle,
  Phone
} from 'lucide-react';
import SupportNav from '../components/SupportNav.jsx';
import {
  homeHero,
  homePromises,
  heroAppearance,
  heroSlot,
  cardSlot,
  serviceCardTile
} from '../../../shared/site-appearance.js';
import { customerServices, menuLabel, visibleServices } from '../../../shared/navigation.js';
import { BannerMedia, BannerTextPlane } from '../components/BannerCanvas.jsx';
import { hasDocumentTitle, RichText, FormattedText } from '../components/RichText.jsx';
import { ConsultationLink } from '../components/ConsultationLink.jsx';
import { serviceByPage, serviceInquiry } from '../../../shared/consultation.js';
import { bannerLineBreaks } from '../../../shared/banner-text.js';
import PhoneShowcase, { PhoneImage, visibleHighlights } from '../components/PhoneShowcase.jsx';

function HeroActions() {
  return (
    <div className="hero-actions">
      <div>
        <Link className="btn primary" to="/phones">
          내 조건으로 월 요금 계산하기 <Icon name="ArrowRight" size={18} />
        </Link>
        <ConsultationLink className="btn light-outline" service="고객문의">
          부담 없이 1분 상담 신청
        </ConsultationLink>
      </div>
      <p>상담만 받아도 무료이며, 가입을 강요하지 않아요.</p>
    </div>
  );
}

function PageIntro({ slug, data, visual, children }) {
  const home = slug === 'home';
  const image = visual?.image || visual?.mobile;
  if (Array.isArray(data.layers)) {
    return (
      <Hero data={data} image={image} home={home}>
        {children}
      </Hero>
    );
  }
  return (
    <section
      className={'wrap hero page-intro ' + (home ? 'hero-home shop-intro' : 'service-intro')}
      data-page={slug}
    >
      <div className="intro-copy">
        {data.kicker && <p className="intro-note preserve">{bannerLineBreaks(data.kicker)}</p>}
        <h1 className="preserve">
          {data.title.filter(Boolean).map(bannerLineBreaks).join('\n') ||
            menuLabel(slug) ||
            '혜택소'}
        </h1>
        {data.description && (
          <p className="intro-description preserve">{bannerLineBreaks(data.description)}</p>
        )}
        {children}
      </div>
      <picture>
        {visual?.mobile && <source media="(max-width: 700px)" srcSet={visual.mobile} />}
        <img
          alt=""
          src={
            image || (home ? '/media/showroom.png' : '/media/service-showroom/' + slug + '.webp')
          }
        />
      </picture>
    </section>
  );
}

export function Banner() {
  const { banners, settings, appearance } = useSite(),
    [index, setIndex] = useState(0),
    [paused, pause] = useState(false),
    [hover, hovering] = useState(false),
    [focused, setFocused] = useState(false);
  const reduced =
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const slide = banners.length ? index % banners.length : 0,
    active = banners[slide];
  const autoplay = Boolean(settings.banner_autoplay) && settings.motion !== 'off' && !reduced;
  useEffect(() => {
    if (!autoplay || paused || hover || focused || banners.length < 2) return;
    const timer = setInterval(
      () => setIndex((i) => (i + 1) % banners.length),
      1000 * (settings.banner_interval || 6)
    );
    return () => clearInterval(timer);
  }, [autoplay, settings.banner_interval, paused, hover, focused, banners.length]);
  if (!active) {
    const visual = appearance?.[heroSlot('home')];
    const fallback = heroAppearance(homeHero, visual);
    return (
      <PageIntro slug="home" data={fallback} visual={visual}>
        <HeroActions />
      </PageIntro>
    );
  }
  const media = (
    <BannerMedia
      image={active.image || (active.kind === 'image' ? active.mobile : '')}
      kind={active.kind}
      fit={active.fit}
      alt={active.alt}
      playing={!reduced}
    />
  );
  const layered = Array.isArray(active.layers);
  return (
    <section className="home-slides" aria-label="홈 배너">
      <div
        className={'banner ' + (layered ? 'banner-layered' : '')}
        onMouseEnter={() => hovering(true)}
        onMouseLeave={() => hovering(false)}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
        }}
      >
        {active.link && active.kind !== 'video' ? <a href={active.link}>{media}</a> : media}
        {active.intro &&
          (layered ? (
            <BannerTextPlane
              layers={active.layers}
              className="banner-slide-plane"
              headingFallback={active.title}
            />
          ) : (
            <div className="banner-intro">
              <h1 className="preserve">{bannerLineBreaks(active.title || '')}</h1>
              {active.body && <p className="preserve">{bannerLineBreaks(active.body)}</p>}
            </div>
          ))}
        {banners.length > 1 && (
          <div className="banner-controls" role="group" aria-label="배너 재생 제어">
            <button
              type="button"
              aria-label="이전 배너"
              onClick={() => setIndex((slide + banners.length - 1) % banners.length)}
            >
              ‹
            </button>
            {banners.length <= 6 ? (
              <div className="slide-indicators">
                {banners.map((banner, i) => (
                  <button
                    key={banner.id ?? i}
                    type="button"
                    aria-label={i + 1 + '번째 배너 보기'}
                    aria-current={slide === i ? 'true' : undefined}
                    onClick={() => setIndex(i)}
                  >
                    <span />
                  </button>
                ))}
              </div>
            ) : (
              <select
                aria-label="배너 선택"
                value={slide}
                onChange={(event) => setIndex(Number(event.target.value))}
              >
                {banners.map((banner, i) => (
                  <option key={banner.id ?? i} value={i}>
                    {i + 1} / {banners.length}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              aria-label="다음 배너"
              onClick={() => setIndex((slide + 1) % banners.length)}
            >
              ›
            </button>
            {autoplay && (
              <button
                type="button"
                aria-label={paused ? '자동 넘김 재생' : '자동 넘김 정지'}
                onClick={() => pause(!paused)}
              >
                {paused ? '▶' : 'Ⅱ'}
              </button>
            )}
          </div>
        )}
      </div>
      <div className="wrap">
        <HeroActions />
      </div>
    </section>
  );
}
function ServiceDirectory({ services, illustrated = false }) {
  const [pressedService, setPressedService] = useState(null);
  const releasePress = () => setPressedService(null);

  return (
    <ul
      className={illustrated ? 'service-directory service-gallery' : 'service-directory'}
      onPointerUp={releasePress}
      onPointerCancel={releasePress}
      onPointerLeave={releasePress}
    >
      {services.map(({ slug, label, description }, index) => (
        <li
          key={slug}
          data-service={illustrated ? slug : undefined}
          data-reveal={illustrated || undefined}
          style={illustrated ? { '--service-delay': (index % 5) * 35 + 'ms' } : undefined}
        >
          <Link
            to={'/' + slug}
            data-pressed={pressedService === slug || undefined}
            onPointerDown={
              illustrated
                ? (event) => {
                    if (event.isPrimary && event.pointerType !== 'mouse') setPressedService(slug);
                  }
                : undefined
            }
          >
            {illustrated && (
              <span className="service-visual" aria-hidden="true">
                <img
                  className="service-photo"
                  src={'/media/service-miniatures/' + slug + '.webp'}
                  alt=""
                  width="192"
                  height="192"
                  loading="lazy"
                  decoding="async"
                />
              </span>
            )}
            <strong>{label}</strong>
            <small>{description}</small>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PhoneRail({ phones, motion }) {
  const rail = useRef(null),
    id = useId();
  const [edges, setEdges] = useState({ left: false, right: false });
  useEffect(() => {
    const node = rail.current;
    function measure() {
      const left = node.scrollLeft > 1,
        right = node.scrollWidth - node.clientWidth - node.scrollLeft > 1;
      setEdges((previous) =>
        previous.left === left && previous.right === right ? previous : { left, right }
      );
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    node.addEventListener('scroll', measure, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      node.removeEventListener('scroll', measure);
    };
  }, [phones.length]);
  function scroll(direction) {
    const node = rail.current,
      smooth = motion !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    node.scrollBy({
      left: direction * node.clientWidth * 0.85,
      behavior: smooth ? 'smooth' : 'instant'
    });
  }
  return (
    <div className={'rail-wrap' + (edges.right ? ' rail-more' : '')}>
      <div className="product-rail" id={id} ref={rail} role="region" aria-label="휴대폰 모델 목록">
        {phones.map((phone) => (
          <Link className="rail-item" to={'/phones/' + phone.id} key={phone.id}>
            <small>{phone.closed ? '상담 마감' : phone.manufacturer}</small>
            <PhoneImage phone={phone} />
            <strong>{phone.name}</strong>
          </Link>
        ))}
      </div>
      {(edges.left || edges.right) && (
        <>
          <button
            type="button"
            className="rail-arrow prev"
            aria-label="이전 상품"
            aria-controls={id}
            disabled={!edges.left}
            onClick={() => scroll(-1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="rail-arrow next"
            aria-label="다음 상품"
            aria-controls={id}
            disabled={!edges.right}
            onClick={() => scroll(1)}
          >
            ›
          </button>
        </>
      )}
    </div>
  );
}

export function Home() {
  const { appearance, navigation, settings } = useSite();
  const data = useResource('/products'),
    featured = usePublicContent('/highlights');
  const phones = (data.data?.items ?? []).filter(isPublicPhone);
  const highlights = visibleHighlights(featured.data ?? [], phones);
  const manufacturers = new Map(
    phones
      .filter(
        (phone) => !phone.sample && !phone.closed && phone.manufacturer_id && phone.manufacturer
      )
      .map((phone) => [phone.manufacturer_id, phone.manufacturer])
  );
  const services = customerServices(navigation);
  const hasCustomNotes = homePromises.some((_, i) => {
    const card = appearance?.[cardSlot('home', i)];
    return card?.image || card?.title || card?.description;
  });
  return (
    <>
      <Banner />
      <section className="section wrap phone-showcase" aria-labelledby="home-phones">
        <div className="catalog-intro">
          <div>
            <h2 id="home-phones">휴대폰</h2>
            <p>모델을 고르면 월 납부액과 할인 조건을 볼 수 있어요.</p>
          </div>
          <Link className="catalog-all" to="/phones">
            휴대폰 전체보기 <Icon name="ArrowRight" size={17} />
          </Link>
        </div>
        {manufacturers.size > 0 && (
          <nav className="catalog-brands" aria-label="제조사별 휴대폰">
            {[...manufacturers].map(([id, name]) => (
              <Link key={id} to={'/phones?' + new URLSearchParams({ manufacturer: id })}>
                {name}
              </Link>
            ))}
          </nav>
        )}
        <Status resource={data} skeleton />
        {phones.length > 0 && <PhoneRail phones={phones} motion={settings.motion} />}
        {data.data && !phones.length && (
          <p className="message">공개된 휴대폰을 준비하고 있습니다.</p>
        )}
      </section>
      {highlights.length > 0 && (
        <Section title="추천 휴대폰">
          <PhoneShowcase phones={highlights} />
        </Section>
      )}
      <section className="wrap consultation-steps" aria-labelledby="consult-heading">
        <h2 id="consult-heading">상담 안내</h2>
        <ol>
          {[
            ['연락 방법 선택', '전화가 어려우면 문자나 카카오톡을 선택하세요.'],
            ['견적 확인', '월 요금과 약정 기간을 비교해 드려요.'],
            ['가입 결정', '견적만 받아보셔도 괜찮아요.']
          ].map(([title, description]) => (
            <li key={title}>
              <span className="guide-illustration" aria-hidden="true" />
              <div>
                <h3>{title}</h3>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="step-contact">
          <ConsultationLink className="btn primary" service="고객문의">
            무료 상담 신청 <Icon name="ArrowRight" size={17} />
          </ConsultationLink>
          {settings.phone && (
            <a
              className="guide-phone"
              href={'tel:' + settings.phone.replace(/[^+\d]/g, '')}
              aria-label={'대표번호 ' + settings.phone + ' 전화하기'}
            >
              <Icon name="Phone" size={17} /> {settings.phone}
            </a>
          )}
          {settings.hours && <small>상담 시간 {settings.hours}</small>}
        </div>
      </section>
      {services.length > 0 && (
        <Section title="서비스 안내">
          <ServiceDirectory services={services} illustrated />
        </Section>
      )}
      {hasCustomNotes ? (
        <Section title="상담 전 확인할 점" className="home-promises">
          <div className="card-grid columns-3">
            {homePromises.map(([label, icon, tile], index) => {
              const card = appearance?.[cardSlot('home', index)];
              return (
                <article className="service-card" key={label}>
                  {card?.image && <Art tile={tile} src={card.image} />}
                  <div className="card-body">
                    <h3>
                      <Icon name={icon} size={22} />
                      {card?.title ?? label}
                    </h3>
                    <FormattedText
                      text={
                        card?.description ??
                        [
                          '매달 내는 금액과 할인 조건을 나눠 알려드려요.',
                          '신청 전에 약정 기간과 추가 비용을 함께 확인해요.',
                          '상담 후 궁금한 점도 편한 채널로 물어보세요.'
                        ][index]
                      }
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </Section>
      ) : (
        <nav className="wrap home-help" aria-label="상담과 고객센터 바로가기">
          <Link to="/lookup">
            신청한 상담 조회 <ArrowUpRight aria-hidden="true" size={17} />
          </Link>
          <Link to="/board/faq">
            자주 묻는 질문 <ArrowUpRight aria-hidden="true" size={17} />
          </Link>
          <Link to="/board/qna">
            질문답변 <ArrowUpRight aria-hidden="true" size={17} />
          </Link>
        </nav>
      )}
    </>
  );
}
const photoGridColumns = { rental: 4, moving: 2, insurance: 5, mobility: 4 };

function ServiceCards({ data, slug, onInsurance }) {
  const columns = photoGridColumns[slug];
  const { appearance } = useSite();
  const type = serviceByPage[slug];
  return (
    <Section
      title={data.section}
      className={columns ? 'center' : 'service-options options-' + slug}
    >
      <div
        className={
          columns
            ? `card-grid columns-${columns}${slug === 'moving' ? ' moving-service-cards' : ''}`
            : 'service-choices'
        }
      >
        {data.cards.map(([defaultTitle, icon, defaultDetail, defaultSecond, link], index) => {
          const card = appearance?.[cardSlot(slug, index)];
          const title = card?.title ?? defaultTitle,
            detail = card?.description ?? defaultDetail,
            second = card?.secondary ?? defaultSecond;
          return (
            <article
              className={'service-card ' + (slug === 'rental' ? 'rental-type' : '')}
              key={defaultTitle}
            >
              {(columns || card?.image) && (
                <Art tile={serviceCardTile(slug, data, index)} src={card?.image} />
              )}
              <div className="card-body">
                <h3>
                  {columns && (
                    <span className="card-icon">
                      <Icon name={icon} size={23} />
                    </span>
                  )}
                  {title}
                </h3>
                {columns ? (
                  <>
                    <FormattedText text={detail} />
                    {second && (
                      <p className="check-line">
                        <Icon name="Check" size={15} />
                        {second}
                      </p>
                    )}
                  </>
                ) : (
                  <div className="choice-description">
                    <FormattedText text={detail} />
                    {second && <FormattedText text={second} />}
                  </div>
                )}
                {slug === 'insurance' ? (
                  <button className="btn" onClick={() => onInsurance({ title, detail, second })}>
                    자세히 보기 ›
                  </button>
                ) : link ? (
                  <Link className="btn" to={link}>
                    자세히 보기 ›
                  </Link>
                ) : (
                  <ConsultationLink
                    className="btn"
                    service={slug === 'telecom' ? defaultTitle : type}
                    detail={serviceInquiry(slug === 'telecom' ? defaultTitle : type, { title })}
                  >
                    상담 신청 ›
                  </ConsultationLink>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </Section>
  );
}
const consultationTips = {
  telecom: '가족이 쓰는 통신사와 휴대폰 대수를 알려주시면 결합 할인을 확인해 드려요.',
  space: '공간의 용도와 대략적인 면적을 알려주세요.',
  business: '사업장 위치와 개업 예정일을 알려주시면 설치 일정을 함께 확인해 드려요.',
  franchise: '가맹을 희망하는 지역과 궁금한 점을 남겨주세요.'
};

export function ServicePage({ slug }) {
  const { settings, appearance, navigation } = useSite(),
    photoGrid = Boolean(photoGridColumns[slug]),
    name = photoGrid
      ? menuLabel(slug, navigation)
      : (customerServices(navigation).find((item) => item.slug === slug)?.label ??
        menuLabel(slug, navigation));
  const visual = appearance?.[heroSlot(slug)];
  const data = heroAppearance(pages[slug], visual);
  const [detail, setDetail] = useState(null);
  if (slug === 'about')
    return (
      <>
        <Breadcrumb title={name} />
        <AboutPage visual={visual} data={data} />
        <ServiceArticles slug={slug} />
      </>
    );
  return (
    <>
      <Breadcrumb title={name} />
      {photoGrid ? (
        <Hero data={data} image={visual?.image || visual?.mobile} />
      ) : (
        <PageIntro slug={slug} data={data} visual={visual} />
      )}
      {slug === 'support' ? (
        <SupportBody />
      ) : (
        <>
          {slug === 'mobility' && <ServiceModelList key="mobility" kind="mobility" />}
          <ServiceCards data={data} slug={slug} onInsurance={setDetail} />
          {slug === 'rental' && (
            <>
              <RentalItems />
              <ServiceModelList key="rental" kind="rental" />
            </>
          )}
          <Callout
            banner={photoGrid}
            title={
              photoGrid
                ? name + ' 상담이 필요하신가요?'
                : slug === 'telecom'
                  ? '인터넷과 휴대폰을 함께 쓰시나요?'
                  : name + ' 상담'
            }
            description={
              photoGrid
                ? '필요한 조건을 남겨주시면 상담에서 함께 확인합니다.'
                : consultationTips[slug]
            }
            service={serviceByPage[slug]}
            phone={settings.phone}
          />
          {detail && (
            <Modal title={detail.title} onClose={() => setDetail(null)}>
              <FormattedText text={detail.detail} />
              <p>{detail.second}</p>
              <p className="message">보장과 가입 조건은 보험사와 개별 상품에 따라 달라집니다.</p>
              <ConsultationLink
                className="btn primary"
                service="보험"
                detail={serviceInquiry('보험', { title: detail.title })}
              >
                이 보험 상담하기
              </ConsultationLink>
            </Modal>
          )}
        </>
      )}
      {slug !== 'support' && <ServiceArticles slug={slug} />}
    </>
  );
}
function ServiceArticles({ slug }) {
  const { data } = usePublicContent(
    '/content/page?' + new URLSearchParams({ category: 'service:' + slug })
  );
  if (!data?.length) return null;
  return (
    <Section title={slug === 'support' ? '고객센터 추가 안내' : '추가 서비스 안내'}>
      <div className="card-grid columns-4">
        {data.map((item) => (
          <Link className="service-card card-body" key={item.id} to={'/board/page/' + item.id}>
            {item.image && <img loading="lazy" src={item.image} alt="" />}
            <h3>{item.title}</h3>
          </Link>
        ))}
      </div>
    </Section>
  );
}
function RentalItems() {
  const resource = useResource('/content/rental');
  return resource.data?.length ? (
    <Section title="등록된 렌탈 상품">
      <div className="card-grid columns-4">
        {resource.data.map((item) => (
          <Link className="service-card card-body" key={item.id} to={'/board/rental/' + item.id}>
            {item.image && <img loading="lazy" src={item.image} alt="" />}
            <h3>{item.title}</h3>
          </Link>
        ))}
      </div>
    </Section>
  ) : null;
}
function SupportNotice() {
  const recent = usePublicContent('/content?scope=support');
  const notice = recent.data?.find((item) => item.kind === 'notice');
  return (
    <aside className="wrap support-notice">
      <Link to="/board/notice" aria-label="공지사항 전체보기">
        <span className="notice-icon">
          <Megaphone size={30} strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div>
          <h2>공지사항</h2>
          <p>{notice?.title || '등록된 공지사항이 없습니다.'}</p>
        </div>
        <span className="notice-more">
          전체보기 <ArrowUpRight size={18} aria-hidden="true" />
        </span>
      </Link>
    </aside>
  );
}

function SupportBody() {
  const { settings } = useSite(),
    faq = usePublicContent('/content/faq');
  return (
    <>
      <SupportNav />
      <SupportNotice />
      <ServiceArticles slug="support" />
      <Section
        title="고객센터 문의 채널"
        className="support-contact"
        actions={
          <Link className="lookup-shortcut" to="/lookup">
            상담 신청 내역 조회 <ArrowUpRight size={17} aria-hidden="true" />
          </Link>
        }
      >
        <div className="card-grid columns-4 support-channels">
          {[
            [
              '전화 상담',
              Phone,
              settings.phone ? (
                <a href={'tel:' + settings.phone.replace(/[^+\d]/g, '')}>{settings.phone}</a>
              ) : (
                '전화 안내 준비 중'
              ),
              settings.hours
            ],
            [
              '온라인 문의',
              Headset,
              <ConsultationLink className="btn" service="고객문의">
                1:1 문의하기 ›
              </ConsultationLink>
            ],
            [
              '카카오톡 상담',
              MessageCircle,
              <a
                className="btn"
                href={settings.kakao || kakaoChannel}
                target="_blank"
                rel="noopener noreferrer"
              >
                상담하기 ›
              </a>
            ],
            [
              '이메일 문의',
              Mail,
              settings.email ? (
                <a href={'mailto:' + settings.email}>{settings.email}</a>
              ) : (
                '이메일 안내 준비 중'
              )
            ]
          ].map(([title, ChannelIcon, action, note]) => (
            <article className="service-card contact-card" key={title}>
              <ChannelIcon size={23} aria-hidden="true" />
              <h3>{title}</h3>
              <div>{action}</div>
              {note && <p>{note}</p>}
            </article>
          ))}
        </div>
      </Section>
      <Section title="자주 묻는 질문" className="support-faq">
        <Status resource={faq} />
        <FaqBrowser faq={faq}>
          {(questions) => (
            <div className="faq-list">
              {questions.map((item) => (
                <details key={item.id}>
                  <summary>
                    <b>Q</b>
                    <FaqTitle item={item} />
                    <ChevronDown className="faq-caret" size={19} aria-hidden="true" />
                  </summary>
                  <FormattedText text={item.body} />
                </details>
              ))}
            </div>
          )}
        </FaqBrowser>
      </Section>
      <Callout
        title="이용 중 불편한 점이 있었나요?"
        description="개선이 필요한 부분을 알려주세요."
        service="고객의 소리"
        action="의견 남기기"
      />
    </>
  );
}
export function Legal({ kind }) {
  const { settings } = useSite();
  const title = kind === 'privacy' ? '개인정보처리방침' : '이용약관',
    document = settings[kind];
  return (
    <>
      <Breadcrumb title={title} />
      <article className="legal-document wrap">
        {!hasDocumentTitle(document) && <h1>{title}</h1>}
        <RichText minHeading={1} text={document || '등록을 준비하고 있습니다.'} />
      </article>
    </>
  );
}
export function Sitemap() {
  const { navigation } = useSite();
  return (
    <Section title="사이트맵">
      <Link to="/phones" className="btn primary sitemap-phones">
        <Icon name="Smartphone" size={18} />
        휴대폰 전체보기
      </Link>
      <ServiceDirectory services={visibleServices(navigation)} />
      <h3>게시판</h3>
      <ul>
        {Object.entries(boardTitles).map(([key, title]) => (
          <li key={key}>
            <Link to={'/board/' + key}>{title}</Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
