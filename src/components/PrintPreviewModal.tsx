import React from 'react';
import { Download, Info, Printer, X } from 'lucide-react';
import type { ReportOrientation } from '../types/crm';
import { getTodayISODate } from '../data/crmData';

interface PrintPreviewModalProps {
  open: boolean;
  html: string;
  orientation: ReportOrientation;
  canDownloadHtml: boolean;
  canBrowserPrint: boolean;
  onChangeOrientation: (orientation: ReportOrientation) => void;
  onTriggerBrowserPrint: () => void;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({
  open,
  html,
  orientation,
  canDownloadHtml,
  canBrowserPrint,
  onChangeOrientation,
  onTriggerBrowserPrint,
  onClose,
  onToast,
}) => {
  if (!open) return null;

  const isInIframe = (() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  })();

  const handleDownloadPrintableHTML = () => {
    const pageSize = orientation === 'portrait' ? 'A4 portrait' : 'A4 landscape';
    const fontSize = orientation === 'portrait' ? '8.5px' : '9.5px';
    const doc = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Contract CRM — Printable Report (${getTodayISODate()})</title>
  <style>
    @page { size: ${pageSize}; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #0f172a;
      background: #f1f5f9;
      margin: 0;
      padding: 20px;
    }
    .toolbar {
      max-width: ${orientation === 'portrait' ? '760px' : '1060px'};
      margin: 0 auto 14px auto;
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    .toolbar button {
      background: #4f46e5;
      color: #ffffff;
      border: none;
      padding: 8px 14px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
    }
    .sheet {
      max-width: ${orientation === 'portrait' ? '760px' : '1060px'};
      margin: 0 auto;
      background: #ffffff;
      padding: 24px;
      border: 1px solid #cbd5e1;
    }
    table { width: 100%; table-layout: auto; border-collapse: collapse; font-size: ${fontSize}; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th, td { border: 1px solid #cbd5e1; padding: 4px 6px; vertical-align: top; text-align: left; }
    th { white-space: nowrap; }
    .print-nowrap { white-space: nowrap; width: 1%; }
    @media print {
      body { background: #ffffff; padding: 0; }
      .toolbar { display: none !important; }
      .sheet { max-width: none; border: none; padding: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <button type="button" onclick="window.print()">Print / Save PDF</button>
  </div>
  <div class="sheet">
    ${html}
  </div>
</body>
</html>`;

    const blob = new Blob([doc], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Contract_CRM_Report_${getTodayISODate()}.html`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('Printable report HTML downloaded — open it in your browser to print or save as PDF.');
  };

  return (
    <div
      id="print-preview-modal"
      className="no-print fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex flex-col"
    >
      {/* Top Action Bar */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Printer className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              Print &amp; PDF Report Preview
            </h2>
            <p className="text-[11px] text-slate-500">
              A4 {orientation === 'portrait' ? 'Portrait' : 'Landscape'} formatted sheet
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => onChangeOrientation('landscape')}
              className={`px-2.5 py-1 text-xs font-bold cursor-pointer ${
                orientation === 'landscape'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Landscape
            </button>
            <button
              type="button"
              onClick={() => onChangeOrientation('portrait')}
              className={`px-2.5 py-1 text-xs font-bold cursor-pointer ${
                orientation === 'portrait'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Portrait
            </button>
          </div>

          {canDownloadHtml && (
            <button
              type="button"
              onClick={handleDownloadPrintableHTML}
              className="px-3 py-2 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Printable HTML</span>
            </button>
          )}

          {canBrowserPrint && (
            <button
              type="button"
              onClick={onTriggerBrowserPrint}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-2 border border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Close Preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Iframe Notice Banner */}
      {isInIframe && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800 px-4 sm:px-6 py-2 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200">
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Embedded preview mode detected — browser security may block native print dialogs inside
            this frame. Use <strong>Download Printable HTML</strong> or open the app URL in a
            standalone browser tab to print/save as PDF.
          </span>
        </div>
      )}

      {/* Paper Sheet Preview */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-8 bg-slate-200/80 dark:bg-slate-950">
        <div
          className={`mx-auto bg-white text-slate-900 border border-slate-300 shadow-2xl p-6 sm:p-8 overflow-x-auto ${
            orientation === 'portrait'
              ? 'max-w-[760px] [&_table]:text-[9px]'
              : 'max-w-[1060px] [&_table]:text-[10px]'
          } [&_table]:w-full [&_table]:table-auto [&_table]:border-collapse [&_th]:whitespace-nowrap [&_th]:border [&_th]:border-slate-300 [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left [&_td]:border [&_td]:border-slate-300 [&_td]:px-2 [&_td]:py-1.5 [&_td]:align-top [&_.print-nowrap]:whitespace-nowrap [&_.print-nowrap]:w-[1%]`}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </div>
  );
};
