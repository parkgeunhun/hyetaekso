import { faqCategory } from '../pages/content.js';

export default function FaqTitle({ item }) {
  return (
    <span className="faq-title">
      {item.title}
      <span className="faq-category">{faqCategory(item.category)}</span>
    </span>
  );
}
