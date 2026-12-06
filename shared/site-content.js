export const menu=[
  ['about','혜택소 소개','생활 혜택을 연결하는 혜택소','Building2'],
  ['telecom','통신','휴대폰 · 인터넷 · TV','Smartphone'],
  ['rental','렌탈','정수기 · 가전 · 생활 렌탈','Droplet'],
  ['moving','이사·홈','이사 · 입주 청소 · 홈케어','House'],
  ['space','공간','공유오피스 · 인테리어','LampFloor'],
  ['mobility','모빌리티','장기렌트 · 리스 · 차량','CarFront'],
  ['business','사업자 서비스','사업장 통신 · 사무환경','BriefcaseBusiness'],
  ['franchise','가맹안내','가맹 · 창업 · 제휴','Handshake'],
  ['support','고객센터','FAQ · 전화 · 온라인 문의','Headset'],
  ['insurance','보험','필요한 보장을 알아보세요','ShieldCheck']
];
export const pages={
  about:{tile:0,kicker:'',title:['안녕하세요,','혜택소입니다.'],description:'휴대폰을 바꾸거나 인터넷을 새로 설치하면 한 달에 얼마를 내게 될까요? 지금 쓰는 요금을 알려주시면 바꾼 뒤에 내실 금액과 나란히 비교해 드려요.',section:'상담 분야',cards:[
    ['휴대폰','Smartphone','기기 할부금과 통신 요금을 나눠서 월 납부액을 계산해 드려요.','','/phones'],
    ['인터넷·TV','Wifi','가족이 쓰는 통신사에 따라 결합 할인이 얼마나 되는지 살펴봐요.','','/telecom'],
    ['가전 렌탈','Droplet','월 렌탈료와 의무 사용 기간, 방문 관리 주기를 비교해 드려요.','','/rental'],
    ['이사·홈','House','이사 날짜와 짐의 양에 맞춰 이사와 입주 청소를 알아봐 드려요.','','/moving'],
    ['사업자 서비스','BriefcaseBusiness','매장에 필요한 인터넷과 전화, 사무기기 임대 조건을 확인해 드려요.','','/business']]},
  telecom:{tile:1,dark:true,kicker:'',title:['인터넷·TV',''],description:'설치할 곳과 가족이 쓰는 휴대폰 통신사를 알려주세요. 결합 할인까지 반영한 월 요금을 비교해 드립니다.',section:'상품별 상담',cards:[
    ['휴대폰','Smartphone','신규·번호이동·기기변경','통신사별 요금제와 예상 비용','/phones'],
    ['인터넷','Wifi','속도와 월 요금 비교','와이파이 · 결합 할인 상담'],
    ['TV','Tv','IPTV 채널과 콘텐츠','셋톱박스와 인터넷 결합 안내']]},
  rental:{tile:2,kicker:'생활의 편리함을 더하다',title:['가전렌탈, 필요한 순간','최적의 선택'],description:'원하는 가전제품의 월 렌탈료, 관리 방식과 계약 조건을 상담으로 비교하세요.',section:'렌탈 서비스 한눈에 보기',cards:[
    ['정수기','Droplet','냉·온·정수기','직수형 · 얼음 정수기'],['TV / 홈엔터','Tv','TV · 사운드바','OTT 셋톱박스'],
    ['냉장고','Refrigerator','양문형 · 4도어','다양한 용량과 디자인'],['세탁기 / 건조기','WashingMachine','드럼 · 통돌이','건조기 · 워시타워'],
    ['에어컨','AirVent','벽걸이 · 스탠드 · 시스템','계절 구독형 조건 안내'],['공기청정기 / 비데','Wind','공기청정기 · 비데','필터 관리 조건'],
    ['안마의자 / 매트리스','Armchair','안마의자 · 안마기','매트리스 · 침대'],['생활·주방가전','CookingPot','식기세척기 · 전기레인지','로봇청소기 · 커피머신']]},
  moving:{tile:3,kicker:'새로운 시작을 더 편하게',title:['이사부터 정리, 청소까지','생활의 모든 순간을 혜택소에서!'],description:'이사와 홈케어에 필요한 서비스를 살펴보고 지역과 일정에 맞는 견적을 요청하세요.',section:'서비스 한눈에 보기',cards:[
    ['이사 서비스','Truck','포장·반포장·일반 이사','원룸·용달·사무실 이사'],['홈케어 서비스','Sparkles','입주·이사·거주 청소','에어컨 · 매트리스 · 소파 관리']]},
  space:{tile:4,kicker:'공간이 만드는 새로운 가능성',title:['일하는 공간, 사업의 시작','공유오피스부터 인테리어까지'],description:'일하는 공간이 필요한 개인과 기업, 창업을 준비하는 분께 맞는 공간 서비스를 연결합니다.',section:'공간 주요 서비스 안내',cards:[
    ['공유오피스 가맹','Building2','상권·운영 상담','공간 및 브랜드 안내','/franchise'],['인테리어','Armchair','사무실 · 상업 공간','설계와 시공 견적 비교'],['간판·사인','Store','간판 · 사인 · 실내 사인','시안과 설치 일정 상담'],['블라인드·커튼','PanelsTopLeft','사무실 · 상업 공간','제품과 실측 조건 안내']]},
  mobility:{tile:5,kicker:'당신의 새로운 이동 라이프',title:['장기렌트·리스도','혜택소와 함께!'],description:'개인부터 사업자까지. 이용 기간과 예산에 맞춰 차량과 제휴사의 조건을 비교하세요.',section:'모빌리티 주요 서비스',cards:[
    ['장기렌트','CarFront','초기비용과 월 렌탈료 비교','세금 · 보험 조건 안내'],['리스','Car','개인·사업자 맞춤 조건','운용 방식과 금융사 비교'],['전기차·친환경차','Zap','전기차 전용 조건','충전 인프라와 이용 안내'],['사업자·법인 차량','BriefcaseBusiness','사업 유형과 예산에 맞춘 견적','여러 차량 운용 상담']]},
  business:{tile:6,kicker:'사업의 시작부터, 더 큰 성장을 위해',title:['사업에 필요한 모든 솔루션','혜택소 사업자 서비스'],description:'통신부터 사무환경, 인테리어까지. 사업장에 필요한 서비스를 한 번에 상담하세요.',section:'혜택소 사업자 서비스',cards:[
    ['인터넷','Wifi','사무실 인터넷 · 기업 회선','설치 및 이전 상담'],['전화','Phone','인터넷 전화 · 기업전화','대표번호 · ARS'],['사무기기','Printer','복합기 · 프린터 · 팩스','임대·구매 및 유지보수'],['렌탈','Armchair','사무가구 · OA기기','정수기 · 냉난방기'],['인테리어','Building2','사무실 · 상업공간','업종별 맞춤 상담'],['간판·사인','Store','간판 디자인 · 제작','실내외 사인물']]},
  franchise:{tile:4,kicker:'좋은 사람이, 좋은 공간을 만듭니다.',title:['성공이 가까워지는 선택','혜택소 가맹안내'],description:'가맹 준비부터 운영까지 필요한 내용을 상담으로 확인하세요.',section:'혜택소가 제공하는 가맹점 지원',cards:[
    ['브랜드·인테리어 지원','Store','브랜드 및 공간 구성 안내','매장 인테리어 가이드'],['영업·마케팅 지원','ChartNoAxesCombined','온·오프라인 홍보 안내','지역별 프로모션 상담'],['운영 교육 지원','GraduationCap','서비스 실무 교육','상담과 고객 응대 안내'],['전담 운영 지원','Handshake','오픈과 운영 상담','매장 운영 지원']]},
  support:{tile:7,kicker:'',title:['고객센터',''],description:'신청한 상담의 진행 상황을 확인하거나 궁금한 내용을 문의하세요.'},
  insurance:{tile:8,kicker:'당신의 삶을 지키는 든든한 파트너',title:['보험도 혜택소에서','쉽고, 정확하게 살펴보세요!'],description:'생활에 필요한 보험의 주요 보장 항목과 종류별 차이를 알아보세요.',section:'보험 상품 안내',cards:[
    ['실손의료보험','HeartPulse','입원·통원 의료비','보장 범위와 자기부담금 확인'],['종합보험','ShieldCheck','질병과 상해 보장','특약과 보장 한도 확인'],['자동차보험','CarFront','대인·대물·자기신체','운전자 범위와 보장 확인'],['어린이보험','Baby','성장기 질병·상해','가입 조건과 갱신 여부 확인'],['연금·노후보험','HeartHandshake','노후 생활자금','납입과 연금 수령 조건 확인']]}
};
export { serviceTypes } from './consultation.js';
export const boardTitles={notice:'공지사항',faq:'자주 묻는 질문',review:'이용후기',qna:'질문답변',rental:'렌탈 상품'};
export const supportBoards=['notice','faq','qna','review'];
export const isServiceArticle=category=>typeof category==='string'&&category.toLowerCase().startsWith('service:')&&category.length>8;
