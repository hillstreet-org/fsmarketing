import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Box,
  ChevronDown,
  ChevronRight,
  Globe,
  Moon,
  Plug,
  RefreshCw,
  Sun,
  Upload,
} from 'lucide-react';
import { getLocale, setLocale, t, type Locale } from '../lib/i18n';
import type { WorkspaceState } from '../types';

type SettingsTab = 'profile' | 'preference' | 'shortcuts' | 'system' | 'mcp' | 'browser';

const TABS: { id: SettingsTab; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'preference', label: 'Preference' },
  { id: 'shortcuts', label: 'Shortcuts' },
  { id: 'system', label: 'System' },
  { id: 'mcp', label: 'MCP' },
  { id: 'browser', label: 'Browser' },
];

const SHORTCUTS: { group: string; rows: { label: string; keys: string[] }[] }[] = [
  {
    group: 'Sessions',
    rows: [
      { label: 'Switch to Previous Session', keys: ['⌘', '↑'] },
      { label: 'Switch to Next Session', keys: ['⌘', '↓'] },
      { label: 'Show/Hide Left Sidebar', keys: ['⌘', 'B'] },
      { label: 'Show/Hide Right Sidebar', keys: ['⌘', '⌥', 'B'] },
      { label: 'Search in Chat', keys: ['⌘', 'F'] },
      { label: 'Global Search', keys: ['⌘', 'K'] },
      { label: 'Open Settings', keys: ['⌘', ','] },
    ],
  },
  {
    group: 'Input',
    rows: [
      { label: 'Send Message', keys: ['↵'] },
      { label: 'Insert Newline', keys: ['⇧', '↵'] },
    ],
  },
];

const INJECTED_MCP = [
  { name: 'supabase', tag: 'Live Sites', transport: 'streamable-http', tools: 37 },
  { name: 'Social Ops', tag: 'Social Ops', transport: 'stdio', tools: 4 },
  { name: 'Video', tag: 'Accio Video Cut', transport: 'stdio', tools: 2 },
  { name: 'Accio', tag: 'Accio Video Cut', transport: 'stdio', tools: 18 },
  { name: 'Seller', tag: 'Global Seller Agent', transport: 'stdio', tools: 5 },
];

const CUSTOM_MCP = [
  { name: 'composio', transport: 'streamable-http', tools: 12, note: '' },
  { name: 'aas-core-fetch', transport: 'streamable-http', tools: 10, note: 'Using cached tools' },
  { name: 'Firecrawl', transport: 'streamable-http', tools: null as number | null, note: 'Authorize' },
];

function Card({
  children,
  title,
}: {
  children: React.ReactNode;
  title?: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [height, setHeight] = useState<number | null>(null);
  const [label, setLabel] = useState(title || '');
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (title) {
      setLabel(title);
      return;
    }
    const first = bodyRef.current?.firstElementChild as HTMLElement | null;
    const text = (first?.innerText || '').split('\n')[0].trim();
    if (text) setLabel(text.slice(0, 48));
  }, [title]);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = height ?? (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().height;
    const onMove = (ev: MouseEvent) => {
      setHeight(Math.max(72, Math.min(620, startH + (ev.clientY - startY))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <div
      className="relative rounded-2xl bg-[#17171A] border border-[#26262C] px-5 py-4 flex flex-col"
      style={height ? { height } : undefined}
    >
      {title ? (
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="flex items-center justify-between w-full text-left mb-2"
          aria-expanded={!collapsed}
        >
          <span className="text-[11px] tracking-[0.12em] uppercase text-[#71717A]">{title}</span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#52525B] transition-transform ${collapsed ? '-rotate-90' : ''}`}
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          aria-label={label ? `Toggle ${label} section` : 'Toggle section'}
          className="absolute top-2.5 right-3 w-6 h-6 rounded-md flex items-center justify-center text-[#4B4B55] hover:text-[#A1A1AA] hover:bg-[#22222A] z-10"
        >
          <ChevronDown
            className={`w-3.5 h-3.5 transition-transform ${collapsed ? '-rotate-90' : ''}`}
          />
        </button>
      )}
      {collapsed && !title && label && (
        <p className="text-[12.5px] text-[#A1A1AA] pr-8">{label}</p>
      )}
      <div
        ref={bodyRef}
        className={`min-h-0 ${collapsed ? 'hidden' : ''} ${height ? 'flex-1 overflow-y-auto pr-1' : ''} ${
          title ? '' : 'pr-7'
        }`}
      >
        {children}
      </div>
      <span
        onMouseDown={startResize}
        role="separator"
        aria-label="Resize section"
        className="absolute right-2 bottom-1 w-4 h-2 cursor-ns-resize text-[#3A3A44] hover:text-[#6B7280] select-none text-[10px] leading-none text-center"
      >
        ⌄
      </span>
    </div>
  );
}

function KeyCap({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center min-w-[24px] h-[24px] px-1.5 rounded-md bg-[#1F1F24] border border-[#2E2E35] text-[11.5px] text-[#D4D4D8]">
      {children}
    </span>
  );
}

export function SettingsView({
  profile,
  theme,
  onToggleTheme,
  onUpdateProfile,
  onOpenAuthModal,
  onClose,
}: {
  profile: WorkspaceState['profile'];
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onUpdateProfile: (patch: Partial<WorkspaceState['profile']>) => void;
  onOpenAuthModal: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<SettingsTab>('profile');
  const [nameDraft, setNameDraft] = useState(profile.name);
  const [locale, setLocaleState] = useState<Locale>(getLocale());

  const pickLocale = (next: Locale) => {
    setLocale(next);
    setLocaleState(next);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-[#0E0E0F] text-[#E4E4E7] flex flex-col">
      <div className="flex items-center gap-3 px-5 h-12 border-b border-[#1F1F24] shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 text-[13px] text-[#A1A1AA] hover:text-white"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('Back', '返回')}
        </button>
        <span className="text-[13.5px] font-semibold text-white">{t('Settings', '设置')}</span>
      </div>

      <div className="flex-1 min-h-0 flex">
        <nav className="w-[220px] shrink-0 border-r border-[#1F1F24] p-3 space-y-1">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-[13.5px] transition-colors ${
                tab === item.id
                  ? 'bg-[#1E1E23] text-white font-medium'
                  : 'text-[#A1A1AA] hover:bg-[#18181C] hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="flex-1 min-w-0 overflow-y-auto">
          <div className="max-w-[720px] mx-auto px-8 py-7">
            <p className="text-[11px] tracking-[0.12em] uppercase text-[#71717A] mb-3">{tab}</p>

            {tab === 'profile' && (
              <div className="space-y-3">
                <Card>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[13.5px] font-medium text-white">{t('Avatar', '头像')}</p>
                      <p className="text-[12px] text-[#71717A]">
                        {t('Upload an image to set your avatar', '上传图片设置头像')}
                      </p>
                    </div>
                    <div className="relative w-10 h-10 rounded-full bg-[#00A66C] text-white font-semibold flex items-center justify-center">
                      {(profile.name || 'U')[0].toUpperCase()}
                    </div>
                  </div>
                </Card>

                <Card>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[13.5px] font-medium text-white">{t('Name', '名称')}</p>
                      <p className="text-[12px] text-[#71717A]">
                        {t('Set your display name', '设置显示名称')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        value={nameDraft}
                        onChange={(e) => setNameDraft(e.target.value)}
                        className="h-8 w-44 px-2.5 rounded-lg bg-[#111113] border border-[#2D2D34] text-[13px] text-white"
                      />
                      <button
                        type="button"
                        onClick={() => onUpdateProfile({ name: nameDraft.trim() || profile.name })}
                        className="h-8 px-3 rounded-lg bg-[#00A66C] hover:bg-[#059669] text-white text-[12.5px] font-semibold"
                      >
                        {t('Save', '保存')}
                      </button>
                    </div>
                  </div>
                </Card>

                <Card>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[13.5px] font-medium text-white">{t('Email', '邮箱')}</p>
                      <p className="text-[12px] text-[#71717A]">
                        {t('Your login email address', '登录邮箱地址')}
                      </p>
                    </div>
                    <span className="text-[13px] text-[#A1A1AA]">{profile.email || '—'}</span>
                  </div>
                </Card>

                <Card>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[13.5px] font-medium text-white">{t('Phone', '手机号')}</p>
                      <p className="text-[12px] text-[#71717A]">
                        {t('Your login phone number', '登录手机号')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onOpenAuthModal}
                      className="h-8 px-3 rounded-full border border-[#34343D] text-[12.5px] text-[#E4E4E7] hover:border-[#00A66C]"
                    >
                      {t('Bind Your Phone Number', '绑定手机号')}
                    </button>
                  </div>
                </Card>
              </div>
            )}

            {tab === 'preference' && (
              <div className="space-y-3">
                <Card>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[13.5px] font-medium text-white">{t('Appearance', '外观')}</p>
                      <p className="text-[12px] text-[#71717A]">
                        {t('Switch between light and dark interface', '切换浅色与深色界面')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleTheme}
                      className="h-8 px-3.5 rounded-full bg-[#1F1F24] border border-[#34343D] text-[12.5px] text-white inline-flex items-center gap-1.5"
                    >
                      {theme === 'dark' ? (
                        <>
                          <Sun className="w-3.5 h-3.5 text-amber-400" />
                          {t('Light', '浅色')}
                        </>
                      ) : (
                        <>
                          <Moon className="w-3.5 h-3.5 text-[#34D399]" />
                          {t('Dark', '深色')}
                        </>
                      )}
                    </button>
                  </div>
                </Card>

                <Card>
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <p className="text-[13.5px] font-medium text-white">
                        {t('Interface language', '界面语言')}
                      </p>
                      <p className="text-[12px] text-[#71717A]">
                        {t('English is the default for every workspace', '默认语言为英文')}
                      </p>
                    </div>
                    <div className="inline-flex rounded-full bg-[#1F1F24] border border-[#34343D] p-0.5">
                      {(['en', 'zh'] as Locale[]).map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => pickLocale(code)}
                          className={`h-7 px-3 rounded-full text-[12.5px] inline-flex items-center gap-1.5 ${
                            locale === code ? 'bg-[#00A66C] text-white' : 'text-[#A1A1AA]'
                          }`}
                        >
                          <Globe className="w-3.5 h-3.5" />
                          {code === 'en' ? 'English' : '中文'}
                        </button>
                      ))}
                    </div>
                  </div>
                </Card>
              </div>
            )}

            {tab === 'shortcuts' && (
              <div className="space-y-3">
                {SHORTCUTS.map((section) => (
                  <Card key={section.group} title={section.group}>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-[11px] tracking-[0.12em] uppercase text-[#71717A]">
                        {section.group}
                      </p>
                      <span className="text-[11.5px] text-[#52525B]">
                        {t('Click the corresponding row to change', '点击对应行可修改')}
                      </span>
                    </div>
                    <div className="divide-y divide-[#22222A]">
                      {section.rows.map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between py-2.5 text-[13.5px]"
                        >
                          <span className="text-[#E4E4E7]">{row.label}</span>
                          <span className="flex items-center gap-1.5">
                            {row.keys.map((k) => (
                              <KeyCap key={k}>{k}</KeyCap>
                            ))}
                          </span>
                        </div>
                      ))}
                    </div>
                  </Card>
                ))}
              </div>
            )}

            {tab === 'system' && (
              <Card>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[13.5px] font-medium text-white">{t('Log Upload', '日志上传')}</p>
                    <p className="text-[12px] text-[#71717A]">
                      {t(
                        'Compress logs and upload it for startup and runtime debugging.',
                        '压缩并上传日志，用于启动和运行调试。',
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => undefined}
                    className="h-8 px-4 rounded-full bg-white text-[#111827] text-[12.5px] font-semibold inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {t('Upload Logs', '上传日志')}
                  </button>
                </div>
              </Card>
            )}

            {tab === 'mcp' && (
              <div className="space-y-5">
                <div>
                  <p className="text-[13.5px] font-medium text-white mb-2">
                    {t('Plugin Injected', '插件注入')}
                  </p>
                  <div className="grid grid-cols-2 gap-3">
                    {INJECTED_MCP.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-2xl bg-[#17171A] border border-[#26262C] p-4"
                      >
                        <div className="flex items-center gap-2">
                          <Box className="w-4 h-4 text-[#A1A1AA]" />
                          <span className="text-[13.5px] font-medium text-white truncate">
                            {item.name}
                          </span>
                          <span className="text-[10.5px] px-1.5 py-0.5 rounded-full border border-[#34343D] text-[#A1A1AA]">
                            {item.tag}
                          </span>
                          <span className="ml-auto inline-flex items-center gap-1 text-[11.5px] text-[#34D399]">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                            {t('Connected', '已连接')}
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px] text-[#71717A]">{item.transport}</p>
                        <div className="mt-3 flex items-center justify-between text-[12px] text-[#A1A1AA]">
                          <span className="inline-flex items-center gap-1.5">
                            <Plug className="w-3.5 h-3.5" />
                            {t(`Tools (${item.tools})`, `工具 (${item.tools})`)}
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-[13.5px] font-medium text-white">{t('Custom', '自定义')}</p>
                    <span className="text-[12px] text-[#A1A1AA]">+ {t('Add', '添加')}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    {CUSTOM_MCP.map((item) => (
                      <div
                        key={item.name}
                        className="rounded-2xl bg-[#17171A] border border-[#26262C] p-4"
                      >
                        <div className="flex items-center gap-2">
                          <Box className="w-4 h-4 text-[#A1A1AA]" />
                          <span className="text-[13.5px] font-medium text-white truncate">
                            {item.name}
                          </span>
                          {item.note === 'Using cached tools' && (
                            <span className="text-[10.5px] px-1.5 py-0.5 rounded-full border border-[#3A3320] text-[#D4B264]">
                              {item.note}
                            </span>
                          )}
                          <span className="ml-auto w-8 h-4 rounded-full bg-[#00A66C] relative">
                            <span className="absolute right-0.5 top-0.5 w-3 h-3 rounded-full bg-white" />
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px] text-[#71717A]">{item.transport}</p>
                        <div className="mt-3 flex items-center justify-between text-[12px] text-[#A1A1AA]">
                          <span className="inline-flex items-center gap-1.5">
                            <Plug className="w-3.5 h-3.5" />
                            {item.tools === null
                              ? t('Tools', '工具')
                              : t(`Tools (${item.tools})`, `工具 (${item.tools})`)}
                            <ChevronRight className="w-3.5 h-3.5" />
                          </span>
                          {item.note === 'Authorize' ? (
                            <span className="text-[#60A5FA]">{t('Authorize', '授权')}</span>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'browser' && (
              <div className="space-y-4">
                <Card>
                  <p className="text-[11px] tracking-[0.12em] uppercase text-[#71717A] mb-2">
                    {t('System Environment', '系统环境')}
                  </p>
                  <div className="flex items-center gap-3 text-[13px] text-[#E4E4E7]">
                    <span>{t('macOS 27.2.1', 'macOS 27.2.1')}</span>
                    <span className="text-[#34343D]">|</span>
                    <span>{t('Architecture arm64', '架构 arm64')}</span>
                  </div>
                </Card>

                <Card>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-[13.5px] font-medium text-white">
                      {t('Browser Catalog', '浏览器目录')}
                    </p>
                    <span className="inline-flex items-center gap-1.5 text-[12px] text-[#A1A1AA]">
                      <RefreshCw className="w-3.5 h-3.5" />
                      {t('Rescan', '重新扫描')}
                    </span>
                  </div>
                  <div className="rounded-xl border border-[#2F6B4F] bg-[#121A16] p-4">
                    <div className="flex items-center gap-2">
                      <span className="w-5 h-5 rounded-full bg-gradient-to-br from-[#EA4335] via-[#FBBC05] to-[#34A853]" />
                      <span className="text-[13.5px] font-medium text-white">Google Chrome</span>
                      <span className="text-[10.5px] px-1.5 py-0.5 rounded-full bg-[#1D3A5C] text-[#7DB6F5]">
                        {t('Active', '当前')}
                      </span>
                      <span className="ml-auto text-[#A1A1AA]">Chromium</span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#71717A]">
                      {t(
                        'Best experience — supports Extension Relay and Direct CDP.',
                        '最佳体验 — 支持扩展中继与直连 CDP。',
                      )}
                    </p>
                    <div className="mt-3 rounded-xl bg-[#0F1512] border border-[#22402F] p-3">
                      <div className="flex items-center gap-2 text-[12.5px] text-[#E4E4E7]">
                        <span>{t('Via Extension', '通过扩展')}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1D3A5C] text-[#7DB6F5]">
                          {t('RECOMMENDED', '推荐')}
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] text-[#71717A]">
                        {t(
                          'Connect via browser extension. Works with all Chromium browsers.',
                          '通过浏览器扩展连接，适用于所有 Chromium 内核浏览器。',
                        )}
                      </p>
                      <p className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] text-[#34D399]">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                        {t('Connected · 6 tab(s)', '已连接 · 6 个标签页')}
                      </p>
                    </div>
                  </div>
                </Card>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="mt-6 inline-flex items-center gap-1.5 text-[12.5px] text-[#71717A] hover:text-white"
            >
              <ArrowUp className="w-3.5 h-3.5" />
              <ArrowDown className="w-3.5 h-3.5" />
              {t('Close settings', '关闭设置')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
