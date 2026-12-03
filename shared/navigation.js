import { menu } from './site-content.js';

export const defaultNavigation = menu.map(([slug, label]) => ({slug, label, visible: true}));

const categories = [
  {id: 'living', label: '통신·생활', slugs: ['telecom', 'rental', 'moving']},
  {id: 'mobility', label: '자동차·보험', slugs: ['mobility', 'insurance']},
  {id: 'business', label: '사업자·제휴', slugs: ['space', 'business', 'franchise']},
  {id: 'help', label: '이용 안내', slugs: ['about', 'support']}
];
const descriptions = new Map(menu.map(([slug, , description]) => [slug, description]));

export function navigationGroups(navigation = defaultNavigation, {includeHidden = false} = {}) {
  return categories.map(({id, label, slugs}) => ({
    id,
    label,
    items: navigation.filter(item => slugs.includes(item.slug) && (includeHidden || item.visible))
      .map(item => ({...item, description: descriptions.get(item.slug)}))
  })).filter(group => group.items.length > 0);
}

export function menuLabel(slug, navigation) {
  return navigation?.find(item => item.slug === slug)?.label ?? menu.find(item => item[0] === slug)?.[1];
}
