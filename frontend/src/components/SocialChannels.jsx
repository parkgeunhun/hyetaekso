import { Instagram } from 'lucide-react';

export const kakaoChannel = 'https://pf.kakao.com/_cxkxjNX';
const instagramProfile = 'https://www.instagram.com/hyetaekso?exln=bXhhYndlMnlnd3ll&utm_source=qr';

export function KakaoIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 3C6.05 3 1.5 6.66 1.5 11.2c0 2.94 2 5.52 5.03 6.97l-1.22 4.1c-.08.28.23.46.46.3l4.84-3.24c.46.05.92.07 1.39.07 5.95 0 10.5-3.66 10.5-8.2S17.95 3 12 3Z" />
    </svg>
  );
}

export default function SocialChannels() {
  return (
    <nav className="footer-social" aria-label="혜택소 소셜 채널">
      <a
        href={kakaoChannel}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="카카오톡 채널 추가"
        title="카카오톡 채널 추가 (새 창)"
      >
        <KakaoIcon />
      </a>
      <a
        href={instagramProfile}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="혜택소 인스타그램"
        title="혜택소 인스타그램 (새 창)"
      >
        <Instagram size={21} strokeWidth={2.1} aria-hidden="true" />
      </a>
    </nav>
  );
}
