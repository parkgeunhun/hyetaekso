export * from '../../../shared/site-content.js';

const faqTopics=['통신','렌탈','이사·홈','공간','모빌리티','보험','사업자 서비스','가맹안내','기타'];

export function faqCategory(value) {
  const name=value?.trim();
  return name&&name!=='전체'?name:'기타';
}

export function faqCategories(questions=[]) {
  return [...new Set([...faqTopics,...questions.map(item=>faqCategory(item.category))])];
}
