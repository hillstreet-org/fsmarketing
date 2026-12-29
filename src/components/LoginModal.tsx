import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

const BANNERS = [
  'https://s.alicdn.com/@img/imgextra/i1/O1CN01p1cCACtizlE2BxNI_!!6000000001000-0-tps-1080-1440.jpg_1200x1200.jpg',
  'https://s.alicdn.com/@img/imgextra/i2/O1CN01WA5isZFcS1J2BxNI_!!6000000003567-0-tps-1080-1440.jpg_1200x1200.jpg',
  'https://s.alicdn.com/@img/imgextra/i1/O1CN01mZrRPAZ66NE2BxNI_!!6000000003369-0-tps-1080-1440.jpg_1200x1200.jpg',
  'https://s.alicdn.com/@img/imgextra/i1/O1CN01rbb6PebStjL2BxNI_!!6000000004283-0-tps-1080-1440.jpg_1200x1200.jpg',
  'https://s.alicdn.com/@img/imgextra/i2/O1CN01SulAQo6jf3G2BxNI_!!6000000006160-0-tps-1080-1440.jpg_1200x1200.jpg',
];

const SNS = [
  {
    id: 'alibaba',
    label: 'Alibaba.com',
    icon: 'https://img.alicdn.com/imgextra/i4/O1CN01yVoevM1blnj9FIy9p_!!6000000003506-2-tps-168-168.png',
  },
  {
    id: 'ali1688',
    label: '1688',
    icon: 'https://img.alicdn.com/imgextra/i2/O1CN01BODuiiAtlTJ0I7tY_!!6000000002216-2-tps-144-112.png',
  },
  {
    id: 'google',
    label: 'Google',
    icon: 'https://img.alicdn.com/imgextra/i2/O1CN01mVhmgd1xut8GKuadN_!!6000000006504-2-tps-168-168.png',
  },
];

const TERMS = [
  {
    label: '使用条款',
    href: 'https://cdn.contract.alibaba.com/terms/common_platform_service/20260406201217181/20260406201217181.html',
  },
  {
    label: '隐私政策',
    href: 'https://cdn.contract.alibaba.com/terms/privacy_policy_full/20260710154044207/20260710154044207.html',
  },
  {
    label: '用户授权协议',
    href: 'https://cdn.contract.alibaba.com/terms/common_platform_service/20260407182342392/20260407182342392.html',
  },
];

type LoginMethod = 'phone' | 'email' | 'wechat';

export function LoginModal({
  open,
  onClose,
  onSignedIn,
}: {
  open: boolean;
  onClose: () => void;
  onSignedIn: (name: string, email?: string, methodLabel?: string) => void;
}) {
  const [method, setMethod] = useState<LoginMethod>('phone');
  const [slide, setSlide] = useState(0);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setInterval(() => setSlide((s) => (s + 1) % BANNERS.length), 4000);
    return () => window.clearInterval(timer);
  }, [open]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [countdown]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    setNotice(null);
  }, [method]);

  if (!open) return null;

  const sendCode = () => {
    if (method === 'phone' && !/^\d{6,11}$/.test(phone.trim())) {
      setNotice('请输入正确的手机号');
      return;
    }
    if (method === 'email' && !email.trim().includes('@')) {
      setNotice('请输入正确的邮箱');
      return;
    }
    setNotice(null);
    setCountdown(60);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreed) {
      setNotice('请先阅读并同意使用条款、隐私政策与用户授权协议');
      return;
    }
    if (method === 'wechat') {
      setNotice('请使用微信扫描二维码登录');
      return;
    }
    if (method === 'phone') {
      if (!/^\d{6,11}$/.test(phone.trim())) {
        setNotice('请输入正确的手机号');
        return;
      }
      if (!/^\d{4,6}$/.test(code.trim())) {
        setNotice('请输入验证码');
        return;
      }
      onSignedIn(`+86 ${phone.trim()}`, undefined, '手机号');
      return;
    }
    if (!email.trim().includes('@')) {
      setNotice('请输入正确的邮箱');
      return;
    }
    onSignedIn(email.trim().split('@')[0], email.trim(), '邮箱');
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="relative w-full max-w-[980px] max-h-[92vh] overflow-hidden rounded-[20px] bg-white dark:bg-[#18181B] border border-[#EEEEEE] dark:border-[#2E2E35] shadow-2xl grid grid-cols-1 md:grid-cols-[1.05fr_1fr]">
        <button
          type="button"
          onClick={onClose}
          aria-label="关闭登录"
          className="absolute right-4 top-4 z-10 w-8 h-8 rounded-full bg-[#F4F4F4] dark:bg-[#24242A] text-[#52525B] dark:text-[#A1A1AA] flex items-center justify-center hover:bg-[#E5E7EB] dark:hover:bg-[#32323A]"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Left banner carousel */}
        <div className="hidden md:block relative bg-[#F4F4F4] dark:bg-[#141416] overflow-hidden">
          {BANNERS.map((src, index) => (
            <img
              key={src}
              src={src}
              alt=""
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
                index === slide ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ))}
          <div className="absolute bottom-5 left-0 right-0 flex items-center justify-center gap-1.5">
            {BANNERS.map((src, index) => (
              <button
                key={src}
                type="button"
                aria-label={`切换到第 ${index + 1} 张`}
                onClick={() => setSlide(index)}
                className={`h-1.5 rounded-full transition-all ${
                  index === slide ? 'w-5 bg-white' : 'w-1.5 bg-white/60'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Right form panel */}
        <div className="px-7 py-8 sm:px-10 sm:py-10 flex flex-col justify-center overflow-y-auto">
          <h1 className="text-[22px] font-semibold leading-snug text-[#111827] dark:text-white">
            登录或注册后开启AI电商经营
          </h1>
          <p className="mt-1.5 text-[13px] text-[#71717A] dark:text-[#8E8E98]">
            登录即可立即开始，赠送免费欢迎额度
          </p>

          <div className="mt-6 flex items-center gap-5 border-b border-[#EEEEEE] dark:border-[#2A2A31]">
            {(
              [
                { id: 'phone', label: '手机号登录' },
                { id: 'email', label: '邮箱登录' },
                { id: 'wechat', label: '微信登录' },
              ] as Array<{ id: LoginMethod; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMethod(tab.id)}
                className={`pb-2.5 text-[13.5px] border-b-2 -mb-px transition-colors ${
                  method === tab.id
                    ? 'border-[#111827] dark:border-white text-[#111827] dark:text-white font-medium'
                    : 'border-transparent text-[#71717A] dark:text-[#8E8E98] hover:text-[#27272A] dark:hover:text-[#D4D4D8]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-3.5">
            {method === 'phone' && (
              <>
                <div className="flex items-center h-11 rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#1B1B21] overflow-hidden">
                  <span className="px-3.5 text-[13.5px] text-[#27272A] dark:text-[#D4D4D8] border-r border-[#EEEEEE] dark:border-[#2A2A31]">
                    +86
                  </span>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 11))}
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={11}
                    placeholder="请输入手机号"
                    className="flex-1 h-full px-3 bg-transparent text-[13.5px] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none"
                  />
                </div>
                <div className="flex items-center h-11 rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#1B1B21] overflow-hidden">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="输入验证码"
                    className="flex-1 h-full px-3.5 bg-transparent text-[13.5px] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={sendCode}
                    disabled={countdown > 0}
                    className="px-3.5 text-[13px] text-[#1EAD6F] dark:text-[#34D399] disabled:text-[#9CA3AF] whitespace-nowrap"
                  >
                    {countdown > 0 ? `${countdown}s 后重新获取` : '获取验证码'}
                  </button>
                </div>
              </>
            )}

            {method === 'email' && (
              <div className="flex items-center h-11 rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#1B1B21] overflow-hidden">
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  autoComplete="email"
                  placeholder="请输入邮箱"
                  className="flex-1 h-full px-3.5 bg-transparent text-[13.5px] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none"
                />
              </div>
            )}

            {method === 'wechat' && (
              <div className="rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-[#FAFAFA] dark:bg-[#1B1B21] p-6 text-center">
                <div className="mx-auto w-32 h-32 rounded-lg border border-dashed border-[#D4D4D8] dark:border-[#3A3A44] flex items-center justify-center text-[12px] text-[#9CA3AF]">
                  微信扫码登录
                </div>
              </div>
            )}

            <button
              type="submit"
              className="w-full h-11 rounded-xl bg-[#1EAD6F] hover:bg-[#199A62] text-white text-[14px] font-medium tracking-[0.2em]"
            >
              登录
            </button>
          </form>

          <div className="mt-5 flex items-center gap-3">
            <span className="flex-1 h-px bg-[#EEEEEE] dark:bg-[#2A2A31]" />
            <span className="text-[12px] text-[#9CA3AF]">或使用</span>
            <span className="flex-1 h-px bg-[#EEEEEE] dark:bg-[#2A2A31]" />
          </div>

          <div className="mt-4 flex items-center justify-center gap-4">
            {SNS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                onClick={() => {
                  if (!agreed) {
                    setNotice('请先阅读并同意使用条款、隐私政策与用户授权协议');
                    return;
                  }
                  onSignedIn(item.label, undefined, item.label);
                }}
                className="w-11 h-11 rounded-full border border-[#E5E7EB] dark:border-[#2F2F36] flex items-center justify-center hover:border-[#1EAD6F]/60"
              >
                <img src={item.icon} alt={item.label} className="w-6 h-6 object-contain" />
              </button>
            ))}
          </div>

          <label className="mt-5 flex items-start gap-2 text-[12px] leading-[22px] text-[#71717A] dark:text-[#8E8E98]">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              className="mt-[5px] w-3.5 h-3.5 accent-[#1EAD6F]"
            />
            <span>
              同意Accio的
              {TERMS.map((term, index) => (
                <span key={term.label}>
                  <a
                    href={term.href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#1EAD6F] dark:text-[#34D399] hover:underline"
                  >
                    {term.label}
                  </a>
                  {index < TERMS.length - 1 ? '、' : '，及接收更多关于Accio产品和服务的信息。'}
                </span>
              ))}
            </span>
          </label>

          {notice && (
            <p className="mt-3 text-[12.5px] text-[#DC2626] dark:text-[#FCA5A5]">{notice}</p>
          )}

          <div className="mt-8 pt-5 border-t border-[#EEEEEE] dark:border-[#2A2A31] text-center text-[12px] text-[#9CA3AF]">
            与Alibaba.com 合作
          </div>
        </div>
      </div>
    </div>
  );
}
