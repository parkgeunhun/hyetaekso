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
