import { isPublicPhone } from '../../../shared/quote.js';
import { plainText } from '../../../shared/rich-document.js';
import { useEffect, useId, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { pages, boardTitles, faqCategories, faqCategory } from './content.js';
import FaqTitle from '../components/FaqTitle.jsx';
import {
  Hero,
  Breadcrumb,
  Section,
  Steps,
  Callout,
  Art,
  Icon,
  Status,
  Modal
} from '../components/common.jsx';
import ServiceModelList from './ServiceModelList.jsx';
import { useSite } from '../layouts/SiteLayout.jsx';
import { usePublicContent, useResource } from '../hooks/data.js';
import { BookOpen, ChevronRight, Megaphone, MessagesSquare, Star } from 'lucide-react';
import {
  homeHero,
  homePromises,
  heroAppearance,
  heroSlot,
  cardSlot,
  serviceCardTile
} from '../../../shared/site-appearance.js';
import { menuLabel, visibleServices } from '../../../shared/navigation.js';
import { BannerMedia, BannerTextPlane } from '../components/BannerCanvas.jsx';
import { hasDocumentTitle, RichText, FormattedText } from '../components/RichText.jsx';
import { ConsultationLink } from '../components/ConsultationLink.jsx';
import { serviceByPage, serviceInquiry } from '../../../shared/consultation.js';
import { bannerLineBreaks } from '../../../shared/banner-text.js';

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
      <Hero data={fallback} image={visual?.image || visual?.mobile} home>
        <HeroActions />
      </Hero>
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
                  src={'/media/service-showroom/' + slug + '.webp'}
                  alt=""
                  width="512"
                  height="256"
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

function HomePhoneImage({ phone }) {
  const [failed, setFailed] = useState('');
  const image = phone.image?.trim();
  const example = !image || failed === image;
  const placeholder = /폴드|fold/i.test(phone.name)
    ? '/media/catalog-fold.svg'
    : '/media/catalog-phone.svg';
  return (
    <span className="home-phone-image">
      <img
        src={example ? placeholder : image}
        alt=""
        loading="lazy"
        onError={example ? undefined : () => setFailed(image)}
      />
      {example && <span>예시 이미지</span>}
    </span>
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
            <HomePhoneImage phone={phone} />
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
    featured = useResource('/highlights');
  const phones = (data.data?.items ?? []).filter(isPublicPhone);
  const highlights = (featured.data ?? []).filter(
    (item) => isPublicPhone(item) && phones.some((phone) => phone.id === item.id)
  );
  const manufacturers = new Map(
    phones
      .filter(
        (phone) => !phone.sample && !phone.closed && phone.manufacturer_id && phone.manufacturer
      )
      .map((phone) => [phone.manufacturer_id, phone.manufacturer])
  );
  const services = visibleServices(navigation);
  return (
    <>
      <Banner />
      <section className="section wrap phone-showcase" aria-labelledby="home-phones">
        <div className="catalog-intro">
          <div>
            <h2 id="home-phones">휴대폰</h2>
            <p>모델을 선택하면 통신사별 요금제와 지원금을 비교할 수 있어요.</p>
          </div>
          <Link className="btn primary catalog-all" to="/phones">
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
          <div className="card-grid columns-2">
            {highlights.map((phone) => (
              <Link className="service-card card-body" key={phone.slot} to={'/phones/' + phone.id}>
                <small>{phone.slot === 'limited' ? '한정 혜택' : '추천 휴대폰'}</small>
                <HomePhoneImage phone={phone} />
                <h3>{phone.name}</h3>
              </Link>
            ))}
          </div>
        </Section>
      )}
      <section className="wrap consultation-steps" aria-labelledby="consult-heading">
        <h2 id="consult-heading">상담은 이렇게 진행돼요</h2>
        <ol>
          <li>
            <span>01</span>
            <div>
              <strong>1분 간편 신청</strong>
              <p>이름과 연락처, 편한 연락 방식을 남겨 주세요.</p>
            </div>
          </li>
          <li>
            <span>02</span>
            <div>
              <strong>조건 비교표 안내</strong>
              <p>카카오톡이나 문자로도 받아볼 수 있어요.</p>
            </div>
          </li>
          <li>
            <span>03</span>
            <div>
              <strong>원하실 때만 진행</strong>
              <p>조건을 충분히 비교하고 결정하세요.</p>
            </div>
          </li>
        </ol>
        {(settings.hours || settings.phone) && (
          <div className="step-contact">
            {settings.hours && <span>상담 시간 {settings.hours}</span>}
            {settings.phone && (
              <a href={'tel:' + settings.phone.replace(/[^+\d]/g, '')}>
                <Icon name="Phone" size={16} /> 대표번호 {settings.phone}
              </a>
            )}
          </div>
        )}
      </section>
      {services.length > 0 && (
        <Section title="서비스 안내">
          <ServiceDirectory services={services} illustrated />
        </Section>
      )}
      <Section
        title={
          <>
            혜택소가 <em>약속</em>드립니다
          </>
        }
        className="center"
      >
        <div className="card-grid columns-3">
          {homePromises.map(([label, icon, tile], index) => {
            const card = appearance?.[cardSlot('home', index)];
            return (
              <article className="service-card" key={label}>
                <Art tile={tile} src={card?.image} />
                <div className="card-body">
                  <h3>
                    <Icon name={icon} size={22} />
                    {card?.title ?? label}
                  </h3>
                  <FormattedText
                    text={card?.description ?? '서비스에 맞는 조건과 이용 방법을 안내합니다.'}
                  />
                </div>
              </article>
            );
          })}
        </div>
      </Section>
    </>
  );
}
function ServiceCards({ data, slug, onInsurance }) {
  const { appearance } = useSite();
  const type = serviceByPage[slug];
  const columns =
    slug === 'business'
      ? 6
      : slug === 'insurance' || slug === 'about'
        ? 5
        : slug === 'telecom'
          ? 3
          : slug === 'moving'
            ? 2
            : 4;
  return (
    <Section title={data.section} className={slug === 'telecom' ? '' : 'center'}>
      <div
        className={`card-grid columns-${columns}${slug === 'moving' ? ' moving-service-cards' : ''}`}
      >
        {data.cards.map(([defaultTitle, icon, defaultDetail, defaultSecond, link], index) => {
          const card = appearance?.[cardSlot(slug, index)];
          const title = card?.title ?? defaultTitle,
            detail = card?.description ?? defaultDetail,
            second = card?.secondary ?? defaultSecond;
          return (
            <article
              className={'service-card ' + (slug === 'about' ? 'value-card' : '')}
              key={defaultTitle}
            >
              {slug !== 'about' && (
                <Art tile={serviceCardTile(slug, data, index)} src={card?.image} />
              )}
              <div className="card-body">
                <h3>
                  <span className="card-icon">
                    <Icon name={icon} size={23} />
                  </span>
                  {title}
                </h3>
                <FormattedText text={detail} />
                {second && (
                  <p className="check-line">
                    <Icon name="Check" size={15} />
                    {second}
                  </p>
                )}
                {slug === 'insurance' ? (
                  <button className="btn" onClick={() => onInsurance({ title, detail, second })}>
                    자세히 보기 ›
                  </button>
                ) : (
                  slug !== 'about' &&
                  (link ? (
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
                  ))
                )}
              </div>
            </article>
          );
        })}
      </div>
    </Section>
  );
}
function AboutCompany({ settings, image }) {
  const info = [
    ['상호', settings.company],
    ['대표자', settings.representative],
    ['사업자등록번호', settings.registration],
    ['주소', settings.address],
    [
      '고객센터',
      settings.phone && (
        <a href={'tel:' + settings.phone.replace(/[^+\d]/g, '')}>
          <strong>{settings.phone}</strong>
        </a>
      )
    ],
    [
      '이메일',
      settings.email && (
        <a href={'mailto:' + settings.email}>
          <strong>{settings.email}</strong>
        </a>
      )
    ]
  ];
  return (
    <>
      <Section title={settings.about_title || '기업 소개'}>
        <div className="about-panel">
          <Art tile={0} src={image} />
          <div>
            <RichText text={settings.about_intro} minHeading={3} />
            <h3>{settings.about_info_title || '회사 정보'}</h3>
            <dl>
              {info
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
            </dl>
          </div>
        </div>
      </Section>
      <Steps title="사업 영역" items={['휴대폰·통신', '인터넷·TV', '생활 서비스', '제휴·가맹']} />
    </>
  );
}
export function ServicePage({ slug }) {
  const { settings, appearance, navigation } = useSite(),
    name = menuLabel(slug, navigation);
  const visual = appearance?.[heroSlot(slug)];
  const data = heroAppearance(pages[slug], visual);
  const [detail, setDetail] = useState(null);
  return (
    <>
      <Breadcrumb title={name} />
      <Hero data={data} image={visual?.image || visual?.mobile} />
      {slug === 'support' ? (
        <SupportBody />
      ) : (
        <>
          {slug === 'mobility' && <ServiceModelList key="mobility" kind="mobility" />}
          <ServiceCards data={data} slug={slug} onInsurance={setDetail} />
          {slug === 'about' && (
            <AboutCompany settings={settings} image={appearance?.['about-company']?.image} />
          )}
          {slug === 'telecom' && (
            <Section title="통신 결합 할인">
              <div className="benefit-box">
                <span>인터넷</span>
                <b>+</b>
                <span>휴대폰</span>
                <b>+</b>
                <span>TV</span>
                <b>=</b>
                <span>결합 할인 상담</span>
              </div>
            </Section>
          )}
          {slug === 'rental' && (
            <>
              <RentalItems />
              <ServiceModelList key="rental" kind="rental" />
            </>
          )}
          <Callout
            title={
              slug === 'about' ? '함께 성장할 파트너를 찾습니다' : name + ' 상담이 필요하신가요?'
            }
            service={slug === 'about' ? '제휴·입점' : serviceByPage[slug]}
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
const supportBoards = [
  ['notice', Megaphone, '새 소식과 변경 사항'],
  ['review', Star, '이용후기 남기기'],
  ['qna', MessagesSquare, '질문 남기기'],
  ['page', BookOpen, '서비스 이용 안내']
];

function SupportBoards() {
  const recent = usePublicContent('/content?scope=support');
  return (
    <nav className="support-boards wrap" aria-label="고객센터 게시판">
      {supportBoards.map(([kind, Symbol, hint]) => {
        const post = recent.data?.find((item) => item.kind === kind);
        const path = '/board/' + kind;
        return (
          <div key={kind}>
            <Link to={path} className="support-board-link">
              <Symbol size={19} aria-hidden="true" />
              {boardTitles[kind]}
              <ChevronRight size={16} aria-hidden="true" />
            </Link>
            {post ? (
              <Link className="support-latest" to={path + '/' + encodeURIComponent(post.id)}>
                {post.title}
              </Link>
            ) : (
              <span>{hint}</span>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function SupportBody() {
  const { settings } = useSite(),
    faq = usePublicContent('/content/faq'),
    [tab, setTab] = useState('전체'),
    [search, setSearch] = useState('');
  const topics = ['전체', ...faqCategories(faq.data ?? [])];
  const terms = search.trim().toLocaleLowerCase('ko').split(/\s+/).filter(Boolean);
  const questions =
    faq.data?.filter(
      (item) =>
        (tab === '전체' || faqCategory(item.category) === tab) &&
        terms.every((term) =>
          (item.title + ' ' + plainText(item.body)).toLocaleLowerCase('ko').includes(term)
        )
    ) ?? [];
  return (
    <>
      <SupportBoards />
      <ServiceArticles slug="support" />
      <Section title="고객센터 문의 채널">
        <div className="card-grid columns-4">
          {[
            [
              '전화 상담',
              'Phone',
              settings.phone ? (
                <a href={'tel:' + settings.phone.replace(/[^+\d]/g, '')}>{settings.phone}</a>
              ) : (
                '전화 안내 준비 중'
              ),
              settings.hours
            ],
            [
              '온라인 문의',
              'Headset',
              <ConsultationLink className="btn" service="고객문의">
                1:1 문의하기 ›
              </ConsultationLink>
            ],
            [
              '카카오톡 상담',
              'Users',
              settings.kakao ? (
                <a className="btn" href={settings.kakao}>
                  상담하기 ›
                </a>
              ) : (
                '상담 채널 준비 중'
              )
            ],
            [
              '이메일 문의',
              'ClipboardList',
              settings.email ? (
                <a href={'mailto:' + settings.email}>{settings.email}</a>
              ) : (
                '이메일 안내 준비 중'
              )
            ]
          ].map(([title, icon, action, note]) => (
            <article className="service-card contact-card" key={title}>
              <Icon name={icon} size={36} />
              <h3>{title}</h3>
              <div>{action}</div>
              {note && <p>{note}</p>}
            </article>
          ))}
        </div>
      </Section>
      <Section
        title="자주 묻는 질문"
        description="고객들이 자주 문의하시는 내용을 모았습니다."
        className="center"
      >
        <div className="tabs">
          {topics.map((topic) => (
            <button key={topic} aria-pressed={tab === topic} onClick={() => setTab(topic)}>
              {topic}
            </button>
          ))}
        </div>
        <label className="faq-search">
          질문 검색
          <input
            type="search"
            value={search}
            placeholder="궁금한 내용을 입력하세요"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <Status resource={faq} />
        {faq.data && (
          <div className="results-toolbar">
            <p role="status">질문 {questions.length}개</p>
            <button
              className="btn"
              type="button"
              disabled={!search && tab === '전체'}
              onClick={() => {
                setSearch('');
                setTab('전체');
              }}
            >
              검색 조건 초기화
            </button>
          </div>
        )}
        <div className="faq-list">
          {questions.map((item) => (
            <details key={item.id}>
              <summary>
                <b>Q</b>
                <FaqTitle item={item} />
              </summary>
              <FormattedText text={item.body} />
            </details>
          ))}
        </div>
        {faq.data && !questions.length && (
          <p className="message">
            {search
              ? '검색 결과가 없습니다. 다른 검색어나 분류를 선택해 주세요.'
              : '이 분류의 등록된 질문이 없습니다.'}
          </p>
        )}
      </Section>
      <Callout title="고객의 소리에 귀 기울이겠습니다" service="고객의 소리" />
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
