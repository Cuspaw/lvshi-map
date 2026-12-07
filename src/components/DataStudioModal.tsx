import { useRef, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import {
  exportDatasetJson,
  generateCsvTemplate,
  parseAndImportJson,
  parseCsvPlaces,
  serializeDataset,
  type ImportSummary,
} from '../services/storage';
import type { AppDataset } from '../types';

interface DataStudioModalProps {
  isOpen: boolean;
  dataset: AppDataset;
  onClose: () => void;
  onApplyDataset: (next: AppDataset, message: string) => void;
  onResetToSeed: () => void;
}

export function DataStudioModal({
  isOpen,
  dataset,
  onClose,
  onApplyDataset,
  onResetToSeed,
}: DataStudioModalProps) {
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [jsonInput, setJsonInput] = useState('');
  const [copiedJson, setCopiedJson] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const jsonFileRef = useRef<HTMLInputElement | null>(null);
  const csvFileRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  const formatSummary = (s: ImportSummary, mode: 'merge' | 'replace') =>
    mode === 'replace'
      ? `已覆盖导入：${s.addedPlaces} 家店铺、${s.addedBloggers} 位博主、${s.mergedVideos} 条视频。`
      : `合并成功：新增 ${s.addedPlaces} 家店铺、${s.addedBloggers} 位博主、${s.mergedVideos} 条视频、${s.mergedNotes} 条笔记。`;

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(serializeDataset(dataset));
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      setFeedback({
        type: 'err',
        text: '剪贴板受限，请改用「下载 JSON 文件」。',
      });
    }
  };

  const runJsonImport = (rawText: string) => {
    try {
      const { dataset: next, summary } = parseAndImportJson(
        rawText,
        dataset,
        importMode
      );
      const msg = formatSummary(summary, importMode);
      setFeedback({ type: 'ok', text: msg });
      setJsonInput('');
      onApplyDataset(next, msg);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : '导入失败',
      });
    }
  };

  const handleJsonFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    runJsonImport(text);
    e.target.value = '';
  };

  const handleDownloadCsvTemplate = () => {
    const csv = generateCsvTemplate();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'lvshi-map-template.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const { places: newPlaces, newBloggers, warnings } = parseCsvPlaces(
      text,
      dataset.bloggers
    );
    e.target.value = '';

    if (newPlaces.length === 0) {
      setFeedback({
        type: 'err',
        text: warnings[0] || '未能从 CSV 中解析出有效点位。',
      });
      return;
    }

    const { dataset: next, summary } = parseAndImportJson(
      JSON.stringify({
        version: 2,
        bloggers: [...dataset.bloggers, ...newBloggers],
        places: newPlaces,
      }),
      dataset,
      'merge'
    );
    const warnSuffix =
      warnings.length > 0 ? `（另有 ${warnings.length} 行被跳过）` : '';
    const msg = `CSV 批量导入成功：新增 ${summary.addedPlaces} 家店铺、${summary.mergedVideos} 条视频${warnSuffix}`;
    setFeedback({ type: 'ok', text: msg });
    onApplyDataset(next, msg);
  };

  return (
    <div className="fixed inset-0 z-[1200] flex items-center justify-center bg-black/65 p-3 sm:p-5 backdrop-blur-sm">
      <div className="apple-glass flex max-h-[90vh] w-full max-w-2xl flex-col rounded-[28px] overflow-hidden">
        <div className="flex items-center justify-between border-b border-white/8 px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-white">
              数据导入导出 · 与朋友共享旅食地图
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              当前共 {dataset.places.length} 家店铺 · {dataset.bloggers.length}{' '}
              位博主（保存在本地浏览器）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="thin-scroll flex-1 overflow-y-auto p-5 space-y-4">
          {feedback && (
            <div
              className={`rounded-2xl px-4 py-3 text-xs font-medium border ${
                feedback.type === 'ok'
                  ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/30'
                  : 'bg-red-500/15 text-red-200 border-red-500/30'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <section className="rounded-2xl border border-white/8 bg-white/4 p-4 space-y-3">
            <div>
              <div className="text-xs font-semibold text-white">
                1. JSON 快照导出与旅伴合并
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                导出文件发给朋友，对方选「合并导入」即可把你的点位与笔记叠加到他的地图上。
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => exportDatasetJson(dataset)}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>下载 JSON 文件</span>
              </button>

              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/6 px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/12 transition cursor-pointer"
              >
                {copiedJson ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5 text-zinc-400" />
                )}
                <span>{copiedJson ? '已复制 JSON' : '复制 JSON 文本'}</span>
              </button>
            </div>

            <div className="pt-3 border-t border-white/8 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 text-xs">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'merge'}
                      onChange={() => setImportMode('merge')}
                      className="accent-amber-500"
                    />
                    <span className="font-medium text-zinc-200">
                      合并导入（推荐）
                    </span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="importMode"
                      checked={importMode === 'replace'}
                      onChange={() => setImportMode('replace')}
                      className="accent-amber-500"
                    />
                    <span className="text-zinc-400">完全覆盖</span>
                  </label>
                </div>

                <div>
                  <input
                    ref={jsonFileRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleJsonFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => jsonFileRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-3.5 py-1.5 text-xs font-semibold text-amber-300 hover:bg-amber-500/25 transition cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>选择 .json 文件</span>
                  </button>
                </div>
              </div>

              <div className="flex gap-2">
                <textarea
                  rows={2}
                  value={jsonInput}
                  onChange={(e) => setJsonInput(e.target.value)}
                  placeholder="或者把 JSON 文本粘贴到这里..."
                  className="flex-1 resize-none rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/50"
                />
                <button
                  type="button"
                  disabled={!jsonInput.trim()}
                  onClick={() => runJsonImport(jsonInput)}
                  className="shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400 disabled:opacity-35 cursor-pointer"
                >
                  导入
                </button>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-white/8 bg-white/4 p-4 space-y-3">
            <div>
              <div className="text-xs font-semibold text-white">
                2. Excel / CSV 批量导入
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-400">
                下载中文模板后用 Excel 整理批量导入。
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/6 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/12 transition cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-400" />
                <span>下载 CSV 模板</span>
              </button>

              <input
                ref={csvFileRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => csvFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>上传 .csv 批量导入</span>
              </button>
            </div>
          </section>

          <section className="rounded-2xl border border-dashed border-white/15 bg-white/3 p-4 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
              <Code2 className="h-4 w-4 text-amber-400" />
              <span>3. 抖音数据扩展接口</span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-relaxed">
              已在 <code className="rounded bg-white/10 px-1 py-0.5 text-zinc-200">src/services/douyinParser.ts</code>{' '}
              预留 <code className="rounded bg-white/10 px-1 py-0.5 text-zinc-200">registerDouyinParser()</code>{' '}
              接入位，后续新增博主或批量同步可无缝叠加。
            </p>
          </section>

          <section className="flex items-center justify-between rounded-2xl border border-white/8 bg-white/4 px-4 py-3">
            <div>
              <div className="text-xs font-semibold text-zinc-200">
                重置为初始博主轨迹数据
              </div>
              <div className="text-[11px] text-zinc-500">
                恢复为内置的「达哥在上海」实测数据
              </div>
            </div>

            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-full border border-white/12 px-3 py-1.5 text-xs text-zinc-300 hover:bg-white/10 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetToSeed();
                    setConfirmReset(false);
                    setFeedback({ type: 'ok', text: '已恢复初始数据。' });
                  }}
                  className="rounded-full bg-red-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-600 cursor-pointer"
                >
                  确定重置
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1 rounded-full border border-white/12 px-3 py-1.5 text-xs text-zinc-300 hover:border-red-400/40 hover:text-red-300 transition cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>重置数据</span>
              </button>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
