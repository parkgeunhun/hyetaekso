import { menu } from './site-content.js';

export const defaultNavigation = menu.map(([slug, label]) => ({slug, label, visible: true}));
const descriptions = new Map(menu.map(([slug, , description]) => [slug, description]));

export function visibleServices(navigation = defaultNavigation) {
  return navigation.filter(item => item.visible && descriptions.has(item.slug))
    .map(item => ({...item, description: descriptions.get(item.slug)}));
}

export function menuLabel(slug, navigation) {
  return navigation?.find(item => item.slug === slug)?.label ?? menu.find(item => item[0] === slug)?.[1];
}

// Keep custom menu labels and the service keys used by existing applications.
export function customerServices(navigation) {
  return visibleServices(navigation).map(item=>({
    ...item,
    label:item.slug==='telecom'&&item.label==='통신'?'인터넷·TV':
      item.slug==='rental'&&item.label==='렌탈'?'가전 렌탈':item.label
  }));
}
