import { useRef, useState } from 'react';
import {
  ChevronDown,
  Download,
  FileText,
  FolderOpen,
  Info,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { KnowledgeDoc, TaskOutput } from '../types';
import { MarkdownRenderer } from './MarkdownRenderer';

interface KnowledgeViewProps {
  knowledgeBase: KnowledgeDoc[];
  taskOutputs: TaskOutput[];
  enabledForAll: boolean;
  onToggleEnabledForAll: () => void;
  onAddKnowledgeDoc: (doc: Omit<KnowledgeDoc, 'id' | 'updatedAt'>) => void;
  onDeleteKnowledgeDoc: (id: string) => void;
  onPromoteOutputToKB: (output: TaskOutput) => void;
  onDeleteOutput: (id: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function KnowledgeView({
  knowledgeBase,
  taskOutputs,
  enabledForAll,
  onToggleEnabledForAll,
  onAddKnowledgeDoc,
  onDeleteKnowledgeDoc,
  onPromoteOutputToKB,
  onDeleteOutput,
}: KnowledgeViewProps) {
  const [tab, setTab] = useState<'kb' | 'outputs'>('kb');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('All types');
  const [newDocOpen, setNewDocOpen] = useState(false);
  const [docName, setDocName] = useState('');
  const [docType, setDocType] = useState<KnowledgeDoc['type']>('Note');
  const [docContent, setDocContent] = useState('');
  const [previewItem, setPreviewItem] = useState<{ title: string; content: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    for (const file of files) {
      const content = await file.text().catch(() => '');
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      const type: KnowledgeDoc['type'] =
        ext === 'md'
          ? 'Markdown'
          : ext === 'csv' || ext === 'xlsx'
          ? 'Spreadsheet'
          : 'Document';
      onAddKnowledgeDoc({
        name: file.name,
        type,
        sizeBytes: file.size || content.length,
        content: content.slice(0, 12000),
        enabled: true,
      });
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim()) return;
    onAddKnowledgeDoc({
      name: docName.trim(),
      type: docType,
      sizeBytes: new Blob([docContent]).size,
      content: docContent.trim(),
      enabled: true,
    });
    setDocName('');
    setDocContent('');
    setNewDocOpen(false);
  };

  const handleDownload = (name: string, content: string) => {
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredKB = knowledgeBase.filter((doc) => {
    if (typeFilter !== 'All types' && doc.type !== typeFilter) return false;
    if (search.trim() && !doc.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const filteredOutputs = taskOutputs.filter((out) => {
    if (typeFilter !== 'All types' && out.type !== typeFilter) return false;
    if (search.trim() && !out.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  return (
    <div className="flex-1 h-full flex flex-col bg-[#0E0E0F] overflow-hidden">
      <div className="flex-1 overflow-y-auto px-8 py-6">
        <div className="max-w-[1160px] mx-auto space-y-5">
          {/* Header Tabs matching Screenshots 7 & 8 */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('kb');
                  setTypeFilter('All types');
                }}
                className={`px-4 py-1.5 rounded-full text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                  tab === 'kb'
                    ? 'bg-[#222227] text-white'
                    : 'text-[#8E8E98] hover:text-white'
                }`}
              >
                Knowledge Base
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('outputs');
                  setTypeFilter('All types');
                }}
                className={`px-4 py-1.5 rounded-full text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                  tab === 'outputs'
                    ? 'bg-[#222227] text-white'
                    : 'text-[#8E8E98] hover:text-white'
                }`}
              >
                Task Outputs
              </button>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="relative">
                <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search"
                  className="w-[210px] h-9 pl-9 pr-3 rounded-full bg-[#161619] border border-[#2B2B31] text-[13px] text-white placeholder:text-[#71717A] focus:outline-none focus:border-[#4B4B55]"
                />
              </div>

              {tab === 'kb' && (
                <>
                  <button
                    type="button"
                    onClick={() => setNewDocOpen(true)}
                    className="h-9 px-4 rounded-full bg-[#1A1A1E] border border-[#2F2F36] hover:border-[#4B4B55] text-[13px] font-medium text-[#E4E4E7] flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="h-9 px-4 rounded-full bg-white hover:bg-[#E4E4E7] text-[#0E0E0F] text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload File</span>
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept=".txt,.md,.csv,.json"
                    className="hidden"
                    onChange={handleUploadFiles}
                  />
                </>
              )}
            </div>
          </div>

          {tab === 'kb' ? (
            <div className="space-y-5">
              {/* Toggle row matching Screenshot 7 */}
              <div className="flex flex-wrap items-center justify-between gap-4 py-1 text-[13px]">
                <div className="flex items-center gap-2 text-[#A1A1AA]">
                  <span>Knowledge base enabled for all AI experts</span>
                  <Info className="w-3.5 h-3.5 text-[#71717A]" />
                  <button
                    type="button"
                    onClick={() => setNewDocOpen(true)}
                    className="text-white underline underline-offset-4 hover:text-[#34D399] ml-1"
                  >
                    Manage
                  </button>
                </div>

                <label className="flex items-center gap-2.5 cursor-pointer">
                  <span className="text-[#D4D4D8]">Enable for all AI experts</span>
                  <button
                    type="button"
                    onClick={onToggleEnabledForAll}
                    className={`w-10 h-[22px] rounded-full p-0.5 transition-colors ${
                      enabledForAll ? 'bg-[#00A66C]' : 'bg-[#34343C]'
                    }`}
                    aria-label="Toggle knowledge base for all AI experts"
                  >
                    <span
                      className={`block w-[18px] h-[18px] rounded-full bg-white transition-transform ${
                        enabledForAll ? 'translate-x-[18px]' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </label>
              </div>

              <div className="border-b border-[#222226]">
                <span className="inline-block pb-2.5 border-b-2 border-white text-[14px] font-semibold text-white">
                  Personal Knowledge Base
                </span>
              </div>

              <div className="relative inline-block">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="appearance-none h-9 pl-3.5 pr-9 rounded-full bg-[#151518] border border-[#2C2C32] text-[13px] text-[#E4E4E7] focus:outline-none cursor-pointer"
                >
                  <option value="All types">All types</option>
                  <option value="Document">Document</option>
                  <option value="Markdown">Markdown</option>
                  <option value="Spreadsheet">Spreadsheet</option>
                  <option value="Note">Note</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#71717A] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {filteredKB.length === 0 ? (
                <div className="py-24 flex flex-col items-center justify-center text-center">
                  <FolderOpen className="w-10 h-10 text-[#52525B] mb-3 stroke-[1.5]" />
                  <p className="text-[14px] text-[#8E8E98]">
                    No content in personal knowledge base yet
                  </p>
                  <button
                    type="button"
                    onClick={() => setNewDocOpen(true)}
                    className="mt-4 h-9 px-4 rounded-full bg-[#1A1A1E] border border-[#2F2F36] hover:border-[#4B4B55] text-[13px] text-white"
                  >
                    Create your first note
                  </button>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#26262C] bg-[#141417] overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#242429] text-[12px] text-[#8E8E98]">
                        <th className="py-3 px-4 font-medium">Name</th>
                        <th className="py-3 px-4 font-medium">Type</th>
                        <th className="py-3 px-4 font-medium text-right">Size</th>
                        <th className="py-3 px-4 font-medium">Updated</th>
                        <th className="py-3 px-4 font-medium text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#202025] text-[13px]">
                      {filteredKB.map((doc) => (
                        <tr key={doc.id} className="hover:bg-[#1A1A1F] transition-colors">
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => setPreviewItem({ title: doc.name, content: doc.content })}
                              className="flex items-center gap-2.5 text-white hover:text-[#34D399] font-medium"
                            >
                              <FileText className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                              <span className="truncate max-w-[300px]">{doc.name}</span>
                            </button>
                          </td>
                          <td className="py-3 px-4 text-[#9CA3AF]">{doc.type}</td>
                          <td className="py-3 px-4 text-right text-[#9CA3AF] font-mono tabular-nums">
                            {formatBytes(doc.sizeBytes)}
                          </td>
                          <td className="py-3 px-4 text-[#9CA3AF] tabular-nums">
                            {formatTimestamp(doc.updatedAt)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteKnowledgeDoc(doc.id)}
                              className="p-1.5 rounded-lg text-[#71717A] hover:text-[#F87171] hover:bg-[#24242A]"
                              title="Delete"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            /* ======================== TASK OUTPUTS TAB ======================== */
            <div className="space-y-4">
              <div className="relative inline-block">
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
                  className="appearance-none h-9 pl-3.5 pr-9 rounded-full bg-[#151518] border border-[#2C2C32] text-[13px] text-[#E4E4E7] focus:outline-none cursor-pointer"
                >
                  <option value="All types">All types</option>
                  <option value="Document">Document</option>
                  <option value="Script">Script</option>
                  <option value="Report">Report</option>
                  <option value="Brief">Brief</option>
                  <option value="Table">Table</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#71717A] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="rounded-2xl border border-[#26262C] bg-[#141417] overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#242429] bg-[#18181C] text-[12.5px] text-[#9CA3AF]">
                      <th className="py-3 px-4 font-medium">Name</th>
                      <th className="py-3 px-4 font-medium">Type</th>
                      <th className="py-3 px-4 font-medium">Size</th>
                      <th className="py-3 px-4 font-medium">Modified</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#202025] text-[13.5px]">
                    {filteredOutputs.map((out) => (
                      <tr key={out.id} className="hover:bg-[#19191E] transition-colors">
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => setPreviewItem({ title: out.name, content: out.content })}
                            className="flex items-center gap-3 text-white hover:text-[#34D399] font-medium"
                          >
                            <span className="w-7 h-7 rounded-lg bg-[#232329] flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4 text-[#B4B4BE]" />
                            </span>
                            <span>{out.name}</span>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-[#B4B4BE]">{out.type}</td>
                        <td className="py-3.5 px-4 text-[#B4B4BE] font-mono tabular-nums">
                          {formatBytes(out.sizeBytes)}
                        </td>
                        <td className="py-3.5 px-4 text-[#B4B4BE] tabular-nums">
                          {formatTimestamp(out.modifiedAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onPromoteOutputToKB(out)}
                              className="text-[12.5px] font-medium text-[#D4D4D8] hover:text-[#34D399] transition-colors whitespace-nowrap"
                            >
                              Upload to KB
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownload(out.name, out.content)}
                              className="p-1.5 rounded-lg text-[#71717A] hover:text-white hover:bg-[#25252B]"
                              title="Download"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteOutput(out.id)}
                              className="p-1.5 rounded-lg text-[#71717A] hover:text-[#F87171] hover:bg-[#25252B]"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="text-center text-[12px] text-[#5F5F68] pt-2">
                — {filteredOutputs.length === 0 ? 'No matching items' : 'No more items'} —
              </p>
            </div>
          )}
        </div>
      </div>

      <footer className="py-3 text-center text-[11.5px] text-[#5F5F68] shrink-0 border-t border-[#1A1A1E]">
        Please ensure uploaded content complies with your organization policies.
      </footer>

      {/* New Note Modal */}
      {newDocOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[520px] rounded-2xl bg-[#18181B] border border-[#2E2E35] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-white">Add Knowledge Base note</h2>
              <button
                type="button"
                onClick={() => setNewDocOpen(false)}
                className="text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateNote} className="space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <input
                  required
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="brand-voice.md"
                  className="col-span-2 h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
                />
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as KnowledgeDoc['type'])}
                  className="h-10 px-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13px] text-white"
                >
                  <option value="Note">Note</option>
                  <option value="Markdown">Markdown</option>
                  <option value="Document">Document</option>
                  <option value="Brief">Brief</option>
                </select>
              </div>
              <textarea
                rows={7}
                required
                value={docContent}
                onChange={(e) => setDocContent(e.target.value)}
                placeholder="Paste brand guidelines, supplier pricing rules, Tagalog voice notes, or product specs..."
                className="w-full p-3 rounded-xl bg-[#111113] border border-[#2D2D34] text-[13.5px] text-white focus:outline-none focus:border-[#00A66C]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setNewDocOpen(false)}
                  className="h-9 px-4 rounded-full bg-[#25252B] text-[#E4E4E7] text-[13px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-5 rounded-full bg-[#00A66C] hover:bg-[#059669] text-white text-[13px] font-semibold"
                >
                  Save to KB
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* File Preview Modal */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-[680px] max-h-[82vh] flex flex-col rounded-2xl bg-[#18181B] border border-[#2E2E35] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#27272E] flex items-center justify-between">
              <h3 className="text-[14.5px] font-semibold text-white truncate">
                {previewItem.title}
              </h3>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="text-[#71717A] hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              <MarkdownRenderer content={previewItem.content || '_Empty document._'} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
