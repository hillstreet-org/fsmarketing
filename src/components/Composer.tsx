import React, { useEffect, useRef, useState } from 'react';
import { MODEL_OPTIONS, useModelAvailability, type ModelId } from '../lib/models';
import {
  ArrowUp,
  BookOpen,
  Box,
  ChevronDown,
  ChevronRight,
  Cloud,
  FileText,
  Mic,
  Sparkles,
  MicOff,
  Paperclip,
  Plus,
  Puzzle,
  Settings,
  Square,
  X,
} from 'lucide-react';
import type { KnowledgeDoc, PluginItem, SkillItem } from '../types';

export interface ComposerAttachment {
  name: string;
  mimeType: string;
  size: number;
  textContent?: string;
  dataBase64?: string;
}

interface ComposerProps {
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  onSubmit: (attachments: ComposerAttachment[]) => void;
  onStop?: () => void;
  isStreaming?: boolean;
  plugins: PluginItem[];
  skills: SkillItem[];
  knowledgeBase: KnowledgeDoc[];
  onTogglePlugin: (pluginId: string) => void;
  onToggleSkill: (skillId: string) => void;
  onManagePlugins: () => void;
  onManageSkills: () => void;
  onOpenKnowledge: () => void;
  model: ModelId;
  onChangeModel: (model: ModelId) => void;
  showFreeTag?: boolean;
  helperText?: string;
  minHeightClass?: string;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
}

export function Composer({
  placeholder,
  value,
  onChange,
  onSubmit,
  onStop,
  isStreaming = false,
  plugins,
  skills,
  knowledgeBase,
  onTogglePlugin,
  onToggleSkill,
  onManagePlugins,
  onManageSkills,
  onOpenKnowledge,
  model,
  onChangeModel,
  showFreeTag = false,
  helperText,
  minHeightClass = 'min-h-[104px]',
  footerLeft,
  footerRight,
}: ComposerProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [submenu, setSubmenu] = useState<'none' | 'skills' | 'plugins' | 'kb'>('none');
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const modelAvailability = useModelAvailability();
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const [uploads, setUploads] = useState<Array<{ id: string; name: string; progress: number }>>([]);
  const [isListening, setIsListening] = useState(false);
  const [enhancing, setEnhancing] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const modelRef = useRef<HTMLDivElement>(null);

  const enabledPlugins = plugins.filter((p) => p.installed && p.enabled);

  // Detect trailing `/query` token per Accio Work help-skills spec
  const slashMatch = !slashDismissed ? value.match(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/) : null;
  const slashQuery = slashMatch ? slashMatch[1].toLowerCase() : '';
  const slashResults = slashMatch
    ? skills
        .filter(
          (s) =>
            !slashQuery ||
            s.name.toLowerCase().includes(slashQuery) ||
            s.description.toLowerCase().includes(slashQuery)
        )
        .slice(0, 7)
    : [];

  const applySlashSkill = (skill: SkillItem) => {
    if (!skill.enabled) {
      onToggleSkill(skill.id);
    }
    const updated = value.replace(/(?:^|\s)\/([a-zA-Z0-9_-]*)$/, (match) => {
      const leadingSpace = match.startsWith(' ') ? ' ' : '';
      return `${leadingSpace}/${skill.name} `;
    });
    onChange(updated);
    setSlashIndex(0);
    setSlashDismissed(true);
  };

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
        setSubmenu('none');
      }
      if (modelRef.current && !modelRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const next: ComposerAttachment[] = [];
    for (const file of files.slice(0, 4)) {
      const uploadId = `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setUploads((prev) => [...prev, { id: uploadId, name: file.name, progress: 8 }]);
      const ticker = window.setInterval(() => {
        setUploads((prev) =>
          prev.map((u) => (u.id === uploadId && u.progress < 90 ? { ...u, progress: u.progress + 9 } : u))
        );
      }, 120);
      if (/^image\//.test(file.type)) {
        const dataBase64 = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            const result = String(reader.result || '');
            resolve(result.includes(',') ? result.split(',')[1] : result);
          };
          reader.readAsDataURL(file);
        });
        next.push({ name: file.name, mimeType: file.type, size: file.size, dataBase64 });
      } else {
        const textContent = await file.text().catch(() => '');
        next.push({
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          textContent: textContent.slice(0, 8000),
        });
      }
      window.clearInterval(ticker);
      setUploads((prev) => prev.map((u) => (u.id === uploadId ? { ...u, progress: 100 } : u)));
      window.setTimeout(() => {
        setUploads((prev) => prev.filter((u) => u.id !== uploadId));
      }, 420);
    }
    setAttachments((prev) => [...prev, ...next]);
    setMenuOpen(false);
    setSubmenu('none');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleEnhance = async () => {
    const text = value.trim();
    if (!text || enhancing) return;
    setEnhancing(true);
    try {
      const res = await fetch('/api/enhance', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      const data = await res.json();
      if (data?.ok && typeof data.text === 'string' && data.text.trim()) onChange(data.text.trim());
    } catch {
      /* keep the draft unchanged */
    } finally {
      setEnhancing(false);
    }
  };

  const toggleVoice = () => {
    const SpeechRecognition =
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionLike; SpeechRecognition?: new () => SpeechRecognitionLike }).webkitSpeechRecognition ||
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike }).SpeechRecognition;

    if (!SpeechRecognition) return;
    if (isListening) {
      setIsListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        onChange(value ? `${value} ${transcript}` : transcript);
      }
    };
    recognition.start();
  };

  const handleSend = () => {
    if (isStreaming) return;
    if (!value.trim() && attachments.length === 0) return;
    onSubmit(attachments);
    setAttachments([]);
  };

  const stackPlugins = enabledPlugins.slice(0, 4);
  const overflowCount = Math.max(0, enabledPlugins.length - 4);

  return (
    <div className="w-full">
      <div className="relative rounded-2xl bg-[#1A1A1D] border border-[#2C2C31] focus-within:border-[#3F3F46] transition-colors shadow-[0_6px_28px_rgba(0,0,0,0.35)]">
        {/* Uploads in progress */}
        {uploads.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-3">
            {uploads.map((u) => (
              <div
                key={u.id}
                className="flex items-center gap-2 rounded-lg bg-[#22222A] border border-[#34343A] px-2.5 py-1.5 text-xs text-[#E4E4E7]"
              >
                <span className="w-3.5 h-3.5 rounded-full border-2 border-[#34D399] border-t-transparent animate-spin" />
                <span className="max-w-[150px] truncate">{u.name}</span>
                <span className="w-24 h-1 rounded-full bg-[#34343A] overflow-hidden">
                  <span
                    className="block h-full rounded-full bg-[#34D399] transition-all"
                    style={{ width: `${u.progress}%` }}
                  />
                </span>
                <span className="tabular-nums text-[#8E8E98]">{u.progress}%</span>
              </div>
            ))}
          </div>
        )}

        {/* Attached files */}
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-2 px-4 pt-3">
            {attachments.map((att, idx) => (
              <div
                key={`${att.name}-${idx}`}
                className="flex items-center gap-1.5 rounded-lg bg-[#252529] border border-[#34343A] px-2.5 py-1 text-xs text-[#E4E4E7]"
              >
                <FileText className="w-3.5 h-3.5 text-[#34D399]" />
                <span className="max-w-[160px] truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-[#71717A] hover:text-white ml-0.5"
                  aria-label={`Remove ${att.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* `/` Slash Command Skill Popover */}
        {slashResults.length > 0 && (
          <div className="absolute bottom-full left-0 mb-2 w-full max-w-[380px] z-50 rounded-xl bg-[#18181B] border border-[#2E2E34] shadow-2xl overflow-hidden">
            <div className="px-3 py-1.5 border-b border-[#26262C] text-[11px] font-medium text-[#8E8E98] flex items-center justify-between">
              <span>Invoke a skill (/)</span>
              <span className="font-mono text-[10px]">↑↓ · Enter</span>
            </div>
            <div className="max-h-[240px] overflow-y-auto p-1">
              {slashResults.map((skill, idx) => (
                <button
                  key={skill.id}
                  type="button"
                  onMouseEnter={() => setSlashIndex(idx)}
                  onClick={() => applySlashSkill(skill)}
                  className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors ${
                    idx === slashIndex ? 'bg-[#25252C] text-white' : 'text-[#D4D4D8] hover:bg-[#222228]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium truncate">/{skill.name}</div>
                    <div className="text-[11px] text-[#8E8E98] truncate">{skill.description}</div>
                  </div>
                  <span
                    className={`text-[10.5px] font-medium shrink-0 ${
                      skill.enabled ? 'text-[#34D399]' : 'text-[#71717A]'
                    }`}
                  >
                    {skill.enabled ? 'Active' : 'Enable'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <textarea
          value={value}
          onChange={(e) => {
            onChange(e.target.value);
            setSlashDismissed(false);
            setSlashIndex(0);
          }}
          onKeyDown={(e) => {
            if (slashResults.length > 0) {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSlashIndex((i) => (i + 1) % slashResults.length);
                return;
              }
              if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSlashIndex((i) => (i - 1 + slashResults.length) % slashResults.length);
                return;
              }
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                applySlashSkill(slashResults[slashIndex] || slashResults[0]);
                return;
              }
              if (e.key === 'Escape') {
                e.preventDefault();
                setSlashDismissed(true);
                return;
              }
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder={placeholder}
          className={`w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[14.5px] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none ${minHeightClass}`}
        />

        {/* Composer Toolbar */}
        <div className="flex items-center justify-between px-3 pb-3 pt-1">
          <div className="flex items-center gap-2" ref={popoverRef}>
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen((prev) => !prev);
                  setSubmenu('none');
                }}
                className="w-7 h-7 rounded-full border border-[#34343A] bg-[#232327] hover:bg-[#2C2C32] flex items-center justify-center text-[#D4D4D8] transition-colors"
                aria-label="Add context, skills, or plugins"
              >
                <Plus className="w-4 h-4" />
              </button>

              {menuOpen && (
                <div className="absolute bottom-full left-0 mb-2 z-50 flex items-end gap-1.5">
                  {/* Primary + Popover */}
                  <div className="w-[216px] rounded-xl bg-[#18181B] border border-[#2E2E34] shadow-2xl p-1.5">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-[#E4E4E7] hover:bg-[#25252A] transition-colors text-left"
                    >
                      <Paperclip className="w-4 h-4 text-[#A1A1AA]" />
                      <span>Add files or photos</span>
                    </button>
                    <div className="my-1 border-t border-[#27272C]" />
                    <button
                      type="button"
                      onMouseEnter={() => setSubmenu('skills')}
                      onClick={() => setSubmenu('skills')}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-colors ${
                        submenu === 'skills'
                          ? 'bg-[#25252A] text-white'
                          : 'text-[#E4E4E7] hover:bg-[#25252A]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <BookOpen className="w-4 h-4 text-[#A1A1AA]" />
                        Skills
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#71717A]" />
                    </button>
                    <button
                      type="button"
                      onMouseEnter={() => setSubmenu('plugins')}
                      onClick={() => setSubmenu('plugins')}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] transition-colors ${
                        submenu === 'plugins'
                          ? 'bg-[#25252A] text-white'
                          : 'text-[#E4E4E7] hover:bg-[#25252A]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Puzzle className="w-4 h-4 text-[#A1A1AA]" />
                        Plugins
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-[#71717A]" />
                    </button>
                    <button
                      type="button"
                      onMouseEnter={() => setSubmenu('kb')}
                      onClick={() => {
                        if (knowledgeBase.length === 0) {
                          setMenuOpen(false);
                          onOpenKnowledge();
                        } else {
                          setSubmenu('kb');
                        }
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors text-left ${
                        submenu === 'kb'
                          ? 'bg-[#25252A] text-white'
                          : 'text-[#E4E4E7] hover:bg-[#25252A]'
                      }`}
                    >
                      <Cloud className="w-4 h-4 text-[#A1A1AA]" />
                      <span>Knowledge base</span>
                    </button>
                  </div>

                  {/* Secondary cascading submenu */}
                  {submenu === 'plugins' && (
                    <div className="w-[292px] rounded-xl bg-[#18181B] border border-[#2E2E34] shadow-2xl overflow-hidden">
                      <div className="max-h-[300px] overflow-y-auto p-1.5 space-y-0.5">
                        {plugins.filter((p) => p.installed).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => onTogglePlugin(p.id)}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#242429] transition-colors text-left"
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <span
                                className="w-5 h-5 rounded-md flex items-center justify-center text-[9px] font-bold text-white shrink-0 border border-white/10"
                                style={{ backgroundColor: p.iconBg }}
                              >
                                {p.iconLabel}
                              </span>
                              <span className="text-[12.5px] text-[#E4E4E7] truncate">{p.name}</span>
                            </span>
                            <span
                              className={`w-8 h-[18px] rounded-full p-0.5 transition-colors shrink-0 ${
                                p.enabled ? 'bg-[#10B981]' : 'bg-[#34343A]'
                              }`}
                            >
                              <span
                                className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                                  p.enabled ? 'translate-x-3.5' : 'translate-x-0'
                                }`}
                              />
                            </span>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setSubmenu('none');
                          onManagePlugins();
                        }}
                        className="w-full flex items-center gap-2 px-3.5 py-2.5 border-t border-[#27272C] text-[12.5px] text-[#D4D4D8] hover:bg-[#242429] transition-colors"
                      >
                        <Settings className="w-3.5 h-3.5 text-[#A1A1AA]" />
                        <span>Manage Plugins</span>
                      </button>
                    </div>
                  )}

                  {submenu === 'skills' && (
                    <div className="w-[292px] rounded-xl bg-[#18181B] border border-[#2E2E34] shadow-2xl overflow-hidden">
                      <div className="max-h-[300px] overflow-y-auto p-1.5 space-y-0.5">
                        {skills.map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => onToggleSkill(s.id)}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[#242429] transition-colors text-left"
                          >
                            <span className="text-[12.5px] text-[#E4E4E7] truncate">{s.name}</span>
                            <span
                              className={`text-[11px] font-medium shrink-0 ${
                                s.enabled ? 'text-[#34D399]' : 'text-[#71717A]'
                              }`}
                            >
                              {s.enabled ? 'Active' : 'Off'}
                            </span>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          setSubmenu('none');
                          onManageSkills();
                        }}
                        className="w-full flex items-center gap-2 px-3.5 py-2.5 border-t border-[#27272C] text-[12.5px] text-[#D4D4D8] hover:bg-[#242429] transition-colors"
                      >
                        <Settings className="w-3.5 h-3.5 text-[#A1A1AA]" />
                        <span>Manage Skills</span>
                      </button>
                    </div>
                  )}

                  {submenu === 'kb' && (
                    <div className="w-[260px] rounded-xl bg-[#18181B] border border-[#2E2E34] shadow-2xl overflow-hidden p-1.5">
                      {knowledgeBase.map((doc) => (
                        <button
                          key={doc.id}
                          type="button"
                          onClick={() => {
                            onChange(value ? `${value} @${doc.name}` : `@${doc.name} `);
                            setMenuOpen(false);
                            setSubmenu('none');
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg hover:bg-[#242429] text-[12.5px] text-[#E4E4E7] text-left"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#34D399] shrink-0" />
                          <span className="truncate">{doc.name}</span>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setMenuOpen(false);
                          onOpenKnowledge();
                        }}
                        className="w-full mt-1 border-t border-[#27272C] pt-2 pb-1 px-2.5 text-left text-[12px] text-[#A1A1AA] hover:text-white"
                      >
                        Open Knowledge Base
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/*,.txt,.md,.csv,.json,.pdf"
              className="hidden"
              onChange={handleFileSelect}
            />

            {/* Stacked active plugin icons */}
            <button
              type="button"
              onClick={() => {
                setMenuOpen(true);
                setSubmenu('plugins');
              }}
              className="flex items-center -space-x-1.5 pl-0.5 hover:opacity-90 transition-opacity"
              title="Toggle active plugins"
            >
              {stackPlugins.map((p) => (
                <span
                  key={p.id}
                  className="w-5 h-5 rounded-full flex items-center justify-center text-[8px] font-bold text-white ring-2 ring-[#1A1A1D]"
                  style={{ backgroundColor: p.iconBg }}
                >
                  {p.iconLabel.slice(0, 2)}
                </span>
              ))}
              {overflowCount > 0 && (
                <span className="h-5 min-w-[22px] px-1.5 rounded-full bg-[#2B2B33] text-[10px] font-semibold text-[#D4D4D8] ring-2 ring-[#1A1A1D] flex items-center justify-center tabular-nums">
                  {overflowCount}+
                </span>
              )}
            </button>
          </div>

          {/* Right toolbar controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleEnhance}
              disabled={!value.trim() || enhancing}
              aria-label="Enhance prompt"
              title="Enhance prompt"
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                enhancing
                  ? 'text-[#34D399] animate-pulse'
                  : value.trim()
                    ? 'text-[#A1A1AA] hover:text-white hover:bg-[#25252A]'
                    : 'text-[#52525B] cursor-not-allowed'
              }`}
            >
              <Sparkles className={`w-4 h-4 ${enhancing ? 'animate-spin' : ''}`} />
            </button>

            <div className="relative" ref={modelRef}>
              <button
                type="button"
                onClick={() => setModelMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-[#D4D4D8] hover:bg-[#25252A] transition-colors whitespace-nowrap shrink-0"
              >
                <Box className="w-3.5 h-3.5 text-[#A1A1AA]" />
                <span>{model}</span>
                {showFreeTag && (
                  <span className="text-[11px] font-semibold text-[#34D399]">Free</span>
                )}
                <ChevronDown className="w-3.5 h-3.5 text-[#71717A]" />
              </button>

              {modelMenuOpen && (
                <div className="absolute bottom-full right-0 mb-2 w-72 max-h-[420px] overflow-y-auto rounded-xl bg-[#18181B] border border-[#2E2E34] shadow-2xl p-1.5 z-50">
                  {MODEL_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => {
                        onChangeModel(option.id);
                        setModelMenuOpen(false);
                      }}
                      className={`w-full flex flex-col items-start px-3 py-2 rounded-lg text-left transition-colors ${
                        model === option.id
                          ? 'bg-[#26262C] text-white'
                          : 'text-[#D4D4D8] hover:bg-[#222227]'
                      }`}
                    >
                      <span className="w-full flex items-center gap-1.5 text-[12.5px] font-medium">
                        <span>{option.label}</span>
                        {option.badge && (
                          <span className="text-[10px] font-normal px-1.5 py-0.5 rounded-full border border-[#3F3F46] text-[#A1A1AA]">
                            {option.badge}
                          </span>
                        )}
                        {option.note && (
                          <span className="text-[10px] font-normal px-1.5 py-0.5 rounded-full border border-[#3F3F46] text-[#A1A1AA]">
                            {option.note}
                          </span>
                        )}
                        {modelAvailability && modelAvailability[option.id] === false && (
                          <span className="text-[10px] font-normal px-1.5 py-0.5 rounded-full border border-[#3F3F46] text-[#A1A1AA]">
                            Not connected
                          </span>
                        )}
                        {option.multiplier && (
                          <span className="ml-auto flex items-center gap-1 text-[11px] font-normal text-[#A1A1AA]">
                            {option.strike && <span className="line-through text-[#71717A]">{option.strike}</span>}
                            <span>{option.multiplier}</span>
                          </span>
                        )}
                      </span>
                      {option.hint && (
                        <span className="text-[11px] text-[#71717A]">{option.hint}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleVoice}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                isListening
                  ? 'bg-[#EF4444]/20 text-[#F87171]'
                  : 'text-[#A1A1AA] hover:text-white hover:bg-[#25252A]'
              }`}
              aria-label="Voice input"
              title="Voice input"
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStop}
                className="w-8 h-8 rounded-full bg-[#3F3F46] hover:bg-[#52525B] text-white flex items-center justify-center transition-colors shrink-0"
                aria-label="Stop generation"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSend}
                disabled={!value.trim() && attachments.length === 0}
                className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                  value.trim() || attachments.length > 0
                    ? 'bg-[#00A66C] hover:bg-[#059669] text-white'
                    : 'bg-[#173B2E] text-[#34D399]/60 cursor-not-allowed'
                }`}
                aria-label="Send message"
              >
                <ArrowUp className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {(helperText || footerLeft || footerRight) && (
        <div className="mt-2.5 flex items-center justify-between gap-4 px-1">
          <div className="text-[12px] text-[#71717A] truncate">
            {footerLeft ?? helperText}
          </div>
          {footerRight && <div className="shrink-0">{footerRight}</div>}
        </div>
      )}
    </div>
  );
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  onresult: ((ev: { results?: ArrayLike<ArrayLike<{ transcript?: string }>> }) => void) | null;
  start: () => void;
}
