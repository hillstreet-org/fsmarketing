import { HandleSSOCallback } from '@clerk/react';
import { t, useLocale } from '../lib/i18n';

/**
 * Completes the Clerk OAuth (Google) redirect handshake at /sso-callback and
 * returns to the workspace root once a session exists.
 */
export function SSOCallback() {
  useLocale();
  const backToApp = () => {
    window.location.replace('/');
  };

  return (
    <div className="h-screen w-screen flex flex-col items-center justify-center gap-3 bg-white dark:bg-[#0E0E0F] text-[#111827] dark:text-[#F4F4F5]">
      <div className="w-8 h-8 rounded-full border-2 border-[#1EAD6F] border-t-transparent animate-spin" />
      <p className="text-[13px] text-[#71717A] dark:text-[#8E8E98]">{t('Completing sign-in…', '正在完成登录…')}</p>
      <div className="sr-only">
        <HandleSSOCallback
          navigateToApp={backToApp}
          navigateToSignIn={backToApp}
          navigateToSignUp={backToApp}
        />
      </div>
    </div>
  );
}
