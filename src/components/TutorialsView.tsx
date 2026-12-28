import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  ExternalLink,
  Play,
  PlaySquare,
} from 'lucide-react';
import {
  TUTORIAL_MODULES,
  VIDEO_TUTORIAL_LIBRARY,
  type TutorialModule,
  type VideoTutorialItem,
} from '../data/tradeData';
import { SITE_CONFIG } from '../config/domains';

const TUT_KEY = 'accio-work-tutorials-done-v1';

export function TutorialsView({
  onLaunchTutorial,
}: {
  onLaunchTutorial: (module: TutorialModule) => void;
}) {
  const [completed, setCompleted] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(TUT_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [videoFilter, setVideoFilter] = useState<'All' | VideoTutorialItem['category']>('All');

  useEffect(() => {
    try {
      localStorage.setItem(TUT_KEY, JSON.stringify(completed));
    } catch {
      // ignore storage errors
    }
  }, [completed]);

  const toggleDone = (id: string) => {
    setCompleted((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const pct = Math.round((completed.length / TUTORIAL_MODULES.length) * 100);
  const filteredVideos =
    videoFilter === 'All'
      ? VIDEO_TUTORIAL_LIBRARY
      : VIDEO_TUTORIAL_LIBRARY.filter((v) => v.category === videoFilter);

  return (
    <div className="flex-1 h-full overflow-y-auto bg-[#0E0E0F] px-6 lg:px-8 py-6">
      <div className="max-w-[1080px] mx-auto space-y-8 pb-10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <PlaySquare className="w-5 h-5 text-[#34D399]" />
              <h1 className="text-[26px] font-bold tracking-tight text-white">
                FS Marketing Tutorials & Video Library
              </h1>
            </div>
            <p className="text-[13.5px] text-[#8E8E98] mt-1">
              Complete interactive walkthroughs and video guides covering agents, sourcing, all 10 trade calculators, Product Copy, channels, and SKILL.md playbooks.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <a
              href={SITE_CONFIG.officialYouTubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-4 rounded-full bg-[#19191D] border border-[#2F2F36] hover:border-[#4A4A55] text-[12.5px] text-[#E4E4E7] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 text-[#34D399]" />
              <span>YouTube Channel</span>
            </a>
            <a
              href={SITE_CONFIG.officialTutorialsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 px-4 rounded-full bg-[#19191D] border border-[#2F2F36] hover:border-[#4A4A55] text-[12.5px] text-[#E4E4E7] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Official Docs</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Progress strip */}
        <div className="rounded-2xl bg-[#151518] border border-[#26262C] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-[13.5px] font-semibold text-white">Onboarding Progress</p>
            <p className="text-[12.5px] text-[#8E8E98] mt-0.5 tabular-nums">
              {completed.length} of {TUTORIAL_MODULES.length} walkthroughs completed ({pct}%)
            </p>
          </div>
          <div className="w-full sm:w-[260px] h-2 rounded-full bg-[#24242A] overflow-hidden">
            <div className="h-full bg-[#00A66C] rounded-full transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>

        {/* Interactive Walkthrough cards */}
        <section className="space-y-4">
          <h2 className="text-[17px] font-semibold text-white">Interactive Playbooks</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TUTORIAL_MODULES.map((mod) => {
              const done = completed.includes(mod.id);
              return (
                <div
                  key={mod.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                    done
                      ? 'bg-[#141B18] border-[#244637]'
                      : 'bg-[#151518] border-[#26262C] hover:border-[#393942]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2 text-[12px] text-[#8E8E98]">
                        <span className="font-mono text-[#34D399] font-semibold">{mod.step}</span>
                        <span>·</span>
                        <span>{mod.category}</span>
                        <span>·</span>
                        <span className="tabular-nums">{mod.duration}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleDone(mod.id)}
                        className={`shrink-0 ${done ? 'text-[#34D399]' : 'text-[#52525B] hover:text-white'}`}
                        aria-label={done ? 'Mark incomplete' : 'Mark complete'}
                      >
                        {done ? <CheckCircle2 className="w-5 h-5" /> : <Circle className="w-5 h-5" />}
                      </button>
                    </div>

                    <div>
                      <h3 className="text-[15.5px] font-semibold text-white">{mod.title}</h3>
                      <p className="text-[13px] text-[#9CA3AF] mt-1 leading-relaxed">{mod.summary}</p>
                    </div>

                    <ul className="space-y-1.5 text-[12.5px] text-[#B4B4BE]">
                      {mod.checklist.map((item, idx) => (
                        <li key={idx} className="flex items-start gap-2">
                          <span className="font-mono text-[11px] text-[#71717A] mt-0.5 tabular-nums">
                            {idx + 1}.
                          </span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-[#222228]">
                    <button
                      type="button"
                      onClick={() => toggleDone(mod.id)}
                      className="text-[12px] text-[#8E8E98] hover:text-white"
                    >
                      {done ? 'Completed' : 'Mark complete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onLaunchTutorial(mod)}
                      className="h-8 px-3.5 rounded-full bg-[#182923] hover:bg-[#213B31] border border-[#254A3A] text-[#34D399] text-[12.5px] font-medium inline-flex items-center gap-1.5"
                    >
                      <span>{mod.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Video Curriculum Gallery */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-white">Video Walkthrough Library</h2>
              <p className="text-[12.5px] text-[#8E8E98] mt-0.5">
                Full Accio Work video curriculum mapped directly to matching tools in your FS Marketing workspace.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['All', 'Quickstart', 'Agents & Plugins', 'Sourcing', 'Marketing & Store'] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setVideoFilter(cat)}
                    className={`px-3 py-1 rounded-full text-[12px] font-medium transition-colors whitespace-nowrap ${
                      videoFilter === cat
                        ? 'bg-[#172821] border border-[#245340] text-[#34D399]'
                        : 'text-[#9CA3AF] hover:text-white border border-[#26262C] hover:bg-[#19191E]'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {filteredVideos.map((vid) => (
              <div
                key={vid.id}
                className="rounded-2xl bg-[#151518] border border-[#26262C] hover:border-[#393942] p-4 flex flex-col justify-between gap-3.5 transition-colors"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-[11.5px] text-[#8E8E98]">
                    <span className="truncate">{vid.source}</span>
                    <span className="font-mono tabular-nums shrink-0">{vid.duration}</span>
                  </div>
                  <h3 className="text-[14px] font-semibold text-white leading-snug">
                    {vid.title}
                  </h3>
                  <p className="text-[12px] text-[#9CA3AF] leading-relaxed">{vid.summary}</p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#222228]">
                  <a
                    href={vid.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[12px] font-medium text-[#60A5FA] hover:underline inline-flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span>Watch</span>
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      onLaunchTutorial({
                        id: vid.id,
                        step: 'V',
                        title: vid.title,
                        duration: vid.duration,
                        category: 'Quickstart',
                        summary: vid.summary,
                        checklist: [],
                        actionLabel: 'Open tool',
                        target: vid.target,
                        targetTab: vid.targetTab,
                      })
                    }
                    className="text-[12px] font-medium text-[#34D399] hover:underline inline-flex items-center gap-1"
                  >
                    <span>Open tool</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
