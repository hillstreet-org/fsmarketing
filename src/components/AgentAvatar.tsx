import { useState } from 'react';
import type { Agent } from '../types';

interface AgentAvatarProps {
  agent?: Partial<Agent> | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'card';
  className?: string;
}

export function AgentAvatar({ agent, size = 'md', className = '' }: AgentAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'xs'
      ? 'w-5 h-5 rounded-full text-[10px]'
      : size === 'sm'
      ? 'w-6 h-6 rounded-full text-[11px]'
      : size === 'md'
      ? 'w-8 h-8 rounded-full text-xs'
      : size === 'lg'
      ? 'w-14 h-14 rounded-full text-base'
      : 'w-full h-full rounded-lg text-sm';

  if (agent?.avatarType === 'accio-mark') {
    return (
      <div
        className={`${dims} flex items-center justify-center bg-[rgb(193,225,146)] text-[#0A0A0B] shrink-0 overflow-hidden ${className}`}
        aria-label={agent.name || 'Accio Assistant'}
      >
        <svg viewBox="0 0 36 36" className="w-[70%] h-[70%]" fill="none">
          <rect x="6" y="7" width="24" height="22" rx="4" fill="#18181B" />
          <path d="M18 12L24.5 24H21.2L19.9 21.3H16.1L14.8 24H11.5L18 12Z" fill="#FAFAFA" />
          <path d="M16.9 19H19.1L18 16.5L16.9 19Z" fill="#18181B" />
        </svg>
      </div>
    );
  }

  if (agent?.avatarType === 'scout-svg') {
    return (
      <div
        className={`${dims} flex items-center justify-center bg-gradient-to-br from-[#1E3A5F] to-[#0F172A] text-white shrink-0 overflow-hidden ${className}`}
        aria-label={agent.name || 'Product Finder'}
      >
        <svg viewBox="0 0 40 40" className="w-[76%] h-[76%]" fill="none">
          <circle cx="18" cy="18" r="9" stroke="#60A5FA" strokeWidth="3" fill="#0B1220" />
          <path d="M13 19L16.5 15.5L19.5 18L23.5 13.5" stroke="#34D399" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M24.5 24.5L31.5 31.5" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (agent?.avatar && !imgFailed) {
    return (
      <img
        src={agent.avatar}
        alt={agent.name || 'Agent'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} object-cover object-top shrink-0 bg-[#1C1C20] ${className}`}
      />
    );
  }

  const initials = (agent?.name || 'A')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  return (
    <div
      className={`${dims} flex items-center justify-center font-semibold text-white shrink-0 ${className}`}
      style={{ backgroundColor: agent?.accentColor || '#10B981' }}
      aria-label={agent?.name || 'Agent'}
    >
      {initials || 'A'}
    </div>
  );
}
