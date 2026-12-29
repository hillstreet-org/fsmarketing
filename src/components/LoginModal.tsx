import { t, useLocale } from '../lib/i18n';
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useSignIn, useSignUp } from '@clerk/react';
import { CLERK_ENABLED } from '../lib/clerkConfig';

const BANNERS = [
  'https://s.alicdn.com/@img/imgextra/i1/O1CN01p1cCACtizlE2BxNI_!!6000000001000-0-tps-1080-1440.jpg_1200x1200.jpg',
  'https://s.alicdn.com/@img/imgextra/i2/O1CN01WA5isZFcS1J2BxNI_!!6000000003567-0-tps-1080-1440.jpg_1200x1200.jpg',
  'https://s.alicdn.com/@img/imgextra/i1/O1CN01mZrRPAZ66NE2BxNI_!!6000000003369-0-tps-1080-1440.jpg_1200x1200.jpg',
  'https://s.alicdn.com/@img/imgextra/i1/O1CN01rbb6PebStjL2BxNI_!!6000000004283-0-tps-1080-1440.jpg_1200x1200.jpg',
  'https://s.alicdn.com/@img/imgextra/i2/O1CN01SulAQo6jf3G2BxNI_!!6000000006160-0-tps-1080-1440.jpg_1200x1200.jpg',
];

const SNS = [
  {
    id: 'google',
    label: 'Google',
    strategy: 'oauth_google' as const,
    icon: 'https://img.alicdn.com/imgextra/i2/O1CN01mVhmgd1xut8GKuadN_!!6000000006504-2-tps-168-168.png',
  },
  {
    id: 'alibaba',
    label: 'Alibaba.com',
    strategy: null,
    icon: 'https://img.alicdn.com/imgextra/i4/O1CN01yVoevM1blnj9FIy9p_!!6000000003506-2-tps-168-168.png',
  },
  {
    id: 'ali1688',
    label: '1688',
    strategy: null,
    icon: 'https://img.alicdn.com/imgextra/i2/O1CN01BODuiiAtlTJ0I7tY_!!6000000002216-2-tps-144-112.png',
  },
];

const TERMS = [
  {
    label: 'Terms of Service',
    zhLabel: '使用条款',
    href: 'https://cdn.contract.alibaba.com/terms/common_platform_service/20260406201217181/20260406201217181.html',
  },
  {
    label: 'Privacy Policy',
    zhLabel: '隐私政策',
    href: 'https://cdn.contract.alibaba.com/terms/privacy_policy_full/20260710154044207/20260710154044207.html',
  },
  {
    label: 'User Authorization Agreement',
    zhLabel: '用户授权协议',
    href: 'https://cdn.contract.alibaba.com/terms/common_platform_service/20260407182342392/20260407182342392.html',
  },
];

type LoginMethod = 'phone' | 'email' | 'wechat';

type ClerkErrorLike = { code?: string; message?: string; longMessage?: string } | null | undefined;

function errorText(error: ClerkErrorLike, fallback: string): string {
  return error?.longMessage || error?.message || fallback;
}

export function LoginModal({
  open,
  onClose,
  onSignedIn,
}: {
  open: boolean;
  onClose: () => void;
  onSignedIn: (name: string, email?: string, methodLabel?: string) => void;
}) {
  useLocale();
  const { signIn } = useSignIn();
  const { signUp } = useSignUp();

  const [method, setMethod] = useState<LoginMethod>('email');
  const [slide, setSlide] = useState(0);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [pendingFlow, setPendingFlow] = useState<'signIn' | 'signUp' | null>(null);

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
    setCodeSent(false);
    setPendingFlow(null);
    setCode('');
  }, [method]);

  if (!open) return null;

  const requireTerms = () => {
    if (!agreed) {
      setNotice(t('Please read and accept the Terms of Service, Privacy Policy and User Authorization Agreement', '请先阅读并同意使用条款、隐私政策与用户授权协议'));
      return false;
    }
    return true;
  };

  const sendCode = async () => {
    if (method !== 'email') {
      setNotice(t('This sign-in method is not enabled for this Clerk instance. Please sign in with email.', '当前 Clerk 实例未开启该登录方式，请使用邮箱登录'));
      return;
    }
    if (!email.trim().includes('@')) {
      setNotice(t('Enter a valid email address', '请输入正确的邮箱'));
      return;
    }
    if (!requireTerms()) return;
    if (!CLERK_ENABLED || !signIn || !signUp) {
      setNotice(t('Sign-in service is still loading, please try again shortly', '登录服务正在加载，请稍候再试'));
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const attempt = await signIn.create({ identifier: email.trim() });
      if (attempt.error) {
        if (attempt.error.code === 'form_identifier_not_found') {
          const created = await signUp.create({ emailAddress: email.trim() });
          if (created.error) {
            setNotice(errorText(created.error, t('Could not create the account, please try again', '无法创建账号，请稍后重试')));
            return;
          }
          const sent = await signUp.verifications.sendEmailCode();
          if (sent.error) {
            setNotice(errorText(sent.error, t('Could not send the verification code, please try again', '发送验证码失败，请稍后重试')));
            return;
          }
          setPendingFlow('signUp');
          setCodeSent(true);
          setCountdown(60);
          return;
        }
        setNotice(errorText(attempt.error, t('Could not send the verification code, please try again', '发送验证码失败，请稍后重试')));
        return;
      }
      const sent = await signIn.emailCode.sendCode();
      if (sent.error) {
        setNotice(errorText(sent.error, t('Could not send the verification code, please try again', '发送验证码失败，请稍后重试')));
        return;
      }
      setPendingFlow('signIn');
      setCodeSent(true);
      setCountdown(60);
    } catch (error) {
      setNotice(errorText(error as ClerkErrorLike, t('Could not send the verification code, please try again', '发送验证码失败，请稍后重试')));
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (method !== 'email') {
      setNotice(t('This sign-in method is not enabled for this Clerk instance. Please sign in with email.', '当前 Clerk 实例未开启该登录方式，请使用邮箱登录'));
      return;
    }
    if (!requireTerms()) return;
    if (!codeSent) {
      setNotice(t('Tap “Get code” first', '请先点击“获取验证码”'));
      return;
    }
    if (!/^\d{4,8}$/.test(code.trim())) {
      setNotice(t('Enter the verification code', '请输入验证码'));
      return;
    }
    if (!signIn || !signUp) return;
    setBusy(true);
    setNotice(null);
    try {
      if (pendingFlow === 'signUp') {
        const verified = await signUp.verifications.verifyEmailCode({ code: code.trim() });
        if (verified.error) {
          setNotice(errorText(verified.error, t('Verification failed', '验证码校验失败')));
          return;
        }
        const finalized = await signUp.finalize();
        if (finalized.error) {
          setNotice(errorText(finalized.error, t('Sign-in did not finish, please try again', '登录未完成，请稍后重试')));
          return;
        }
        onSignedIn(email.trim().split('@')[0], email.trim(), t('Email', '邮箱'));
        return;
      }
      const verified = await signIn.emailCode.verifyCode({ code: code.trim() });
      if (verified.error) {
        setNotice(errorText(verified.error, t('Verification failed', '验证码校验失败')));
        return;
      }
      const finalized = await signIn.finalize();
      if (finalized.error) {
        setNotice(errorText(finalized.error, t('Sign-in did not finish, please try again', '登录未完成，请稍后重试')));
        return;
      }
      onSignedIn(email.trim().split('@')[0], email.trim(), t('Email', '邮箱'));
    } catch (error) {
      setNotice(errorText(error as ClerkErrorLike, t('Verification failed', '验证码校验失败')));
    } finally {
      setBusy(false);
    }
  };

  const startSso = async (provider: (typeof SNS)[number]) => {
    if (!requireTerms()) return;
    if (!provider.strategy) {
      setNotice(t(`Clerk instance is not configured for ${provider.label} sign-in. Use email or Google.`, `Clerk 实例未配置 ${provider.label} 登录，请使用邮箱或 Google`));
      return;
    }
    if (!signIn) return;
    const callback = `${window.location.origin}/sso-callback`;
    try {
      const result = await signIn.sso({
        strategy: provider.strategy,
        redirectUrl: callback,
        redirectCallbackUrl: callback,
      });
      if (result?.error) setNotice(errorText(result.error, t('Could not start the redirect sign-in', '跳转登录失败')));
    } catch (error) {
      setNotice(errorText(error as ClerkErrorLike, t('Could not start the redirect sign-in', '跳转登录失败')));
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="relative w-full max-w-[980px] max-h-[92vh] overflow-hidden rounded-[20px] bg-white dark:bg-[#18181B] border border-[#EEEEEE] dark:border-[#2E2E35] shadow-2xl grid grid-cols-1 md:grid-cols-[1.05fr_1fr]">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('Close sign-in', '关闭登录')}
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
                aria-label={t(`Switch to banner ${index + 1}`, `切换到第 ${index + 1} 张`)}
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
            {t('Sign in or sign up to start AI commerce operations', '登录或注册后开启AI电商经营')}
          </h1>
          <p className="mt-1.5 text-[13px] text-[#71717A] dark:text-[#8E8E98]">
            {t('Sign in to start right away — free welcome credits included', '登录即可立即开始，赠送免费欢迎额度')}
          </p>

          <div className="mt-6 flex items-center gap-5 border-b border-[#EEEEEE] dark:border-[#2A2A31]">
            {(
              [
                { id: 'phone', label: t('Phone', '手机号登录') },
                { id: 'email', label: t('Email', '邮箱登录') },
                { id: 'wechat', label: t('WeChat', '微信登录') },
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
                    placeholder={t('Enter phone number', '请输入手机号')}
                    className="flex-1 h-full px-3 bg-transparent text-[13.5px] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none"
                  />
                </div>
                <div className="flex items-center h-11 rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#1B1B21] overflow-hidden">
                  <input
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    inputMode="numeric"
                    maxLength={6}
                    placeholder={t('Enter verification code', '输入验证码')}
                    className="flex-1 h-full px-3.5 bg-transparent text-[13.5px] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={sendCode}
                    disabled={busy}
                    className="px-3.5 text-[13px] text-[#1EAD6F] dark:text-[#34D399] disabled:text-[#9CA3AF] whitespace-nowrap"
                  >
                    {t('Get code', '获取验证码')}
                  </button>
                </div>
                <p className="text-[12px] text-[#9CA3AF]">
                  {t('This Clerk instance currently supports email codes and Google only. Use email to sign in.', '当前 Clerk 实例仅开启邮箱验证码与 Google 登录，手机号登录请改用邮箱。')}
                </p>
              </>
            )}

            {method === 'email' && (
              <>
                <div className="flex items-center h-11 rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#1B1B21] overflow-hidden">
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    type="email"
                    autoComplete="email"
                    placeholder={t('Enter email address', '请输入邮箱')}
                    className="flex-1 h-full px-3.5 bg-transparent text-[13.5px] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none"
                  />
                </div>
                {codeSent && (
                  <div className="flex items-center h-11 rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-white dark:bg-[#1B1B21] overflow-hidden">
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
                      inputMode="numeric"
                      maxLength={8}
                      placeholder={t('Enter verification code', '输入验证码')}
                      className="flex-1 h-full px-3.5 bg-transparent text-[13.5px] text-[#111827] dark:text-white placeholder:text-[#9CA3AF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={sendCode}
                      disabled={countdown > 0 || busy}
                      className="px-3.5 text-[13px] text-[#1EAD6F] dark:text-[#34D399] disabled:text-[#9CA3AF] whitespace-nowrap"
                    >
                      {countdown > 0 ? t(`${countdown}s until resend`, `${countdown}s 后重新获取`) : t('Resend', '重新获取')}
                    </button>
                  </div>
                )}
              </>
            )}

            {method === 'wechat' && (
              <div className="rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] bg-[#FAFAFA] dark:bg-[#1B1B21] p-6 text-center">
                <div className="mx-auto w-32 h-32 rounded-lg border border-dashed border-[#D4D4D8] dark:border-[#3A3A44] flex items-center justify-center text-[12px] text-[#9CA3AF]">
                  {t('Scan to sign in with WeChat', '微信扫码登录')}
                </div>
                <p className="mt-3 text-[12px] text-[#9CA3AF]">{t('This Clerk instance is not configured for WeChat sign-in. Use email or Google.', '当前 Clerk 实例未配置微信登录，请使用邮箱或 Google。')}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full h-11 rounded-xl bg-[#1EAD6F] hover:bg-[#199A62] disabled:opacity-60 text-white text-[14px] font-medium tracking-[0.2em]"
            >
              {busy ? t('Working…', '处理中…') : t('Sign in', '登录')}
            </button>

            {method === 'email' && !codeSent && (
              <button
                type="button"
                onClick={sendCode}
                disabled={busy}
                className="w-full h-10 rounded-xl border border-[#E5E7EB] dark:border-[#2F2F36] text-[13px] text-[#27272A] dark:text-[#D4D4D8] hover:border-[#1EAD6F]/60"
              >
                {t('Get email code', '获取邮箱验证码')}
              </button>
            )}
          </form>

          <div className="mt-5 flex items-center gap-3">
            <span className="flex-1 h-px bg-[#EEEEEE] dark:bg-[#2A2A31]" />
            <span className="text-[12px] text-[#9CA3AF]">{t('or use', '或使用')}</span>
            <span className="flex-1 h-px bg-[#EEEEEE] dark:bg-[#2A2A31]" />
          </div>

          <div className="mt-4 flex items-center justify-center gap-4">
            {SNS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-label={item.label}
                onClick={() => startSso(item)}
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
              {t('I agree to Accio’s', '同意Accio的')}
              {TERMS.map((term, index) => (
                <span key={term.href}>
                  <a
                    href={term.href}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#1EAD6F] dark:text-[#34D399] hover:underline"
                  >
                    {t(term.label, term.zhLabel)}
                  </a>
                  {index < TERMS.length - 1
                    ? t(', ', '、')
                    : t(', and to receive more information about Accio products and services.', '，及接收更多关于Accio产品和服务的信息。')}
                </span>
              ))}
            </span>
          </label>

          {notice && (
            <p className="mt-3 text-[12.5px] text-[#DC2626] dark:text-[#FCA5A5]" data-testid="login-notice">
              {notice}
            </p>
          )}

          <div className="mt-8 pt-5 border-t border-[#EEEEEE] dark:border-[#2A2A31] text-center text-[12px] text-[#9CA3AF]">
            {t('In partnership with Alibaba.com · sign-in powered by Clerk', '与Alibaba.com 合作 · 登录服务由 Clerk 提供')}
          </div>
        </div>
      </div>
    </div>
  );
}
