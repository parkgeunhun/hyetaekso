import { Link } from 'react-router-dom';
import { CircleHelp, MessagesSquare, Megaphone, Star } from 'lucide-react';
import { boardTitles, supportBoards } from '../pages/content.js';
import './support-center.css';

const icons = { notice: Megaphone, faq: CircleHelp, qna: MessagesSquare, review: Star };

export default function SupportNav({ current }) {
  return (
    <nav aria-label="고객센터 게시판" className="support-nav wrap">
      {supportBoards.map((kind) => {
        const Icon = icons[kind];
        return (
          <Link
            key={kind}
            to={'/board/' + kind}
            aria-current={current === kind ? 'page' : undefined}
          >
            <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
            {boardTitles[kind]}
          </Link>
        );
      })}
    </nav>
  );
}
