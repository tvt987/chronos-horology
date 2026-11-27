import {
  getCalibreById,
  getCaseMetalById,
  getDialFinishById,
  getStrapById,
} from '../data/horologyCatalog';
import type { I18nCopy } from '../data/i18n';
import {
  computeWatchPricing,
  formatCurrency,
  sanitizeEngraving,
} from '../engines/boutiqueEngine';
import type {
  CoscAuditReport,
  Currency,
  Language,
  WatchConfiguration,
} from '../types/horology';
import { CloseIcon, CrestIcon, DownloadIcon, PrinterIcon } from './Icons';
import { QrSvg } from './QrSvg';

interface CertificateModalProps {
  open: boolean;
  onClose: () => void;
  config: WatchConfiguration;
  coscReport: CoscAuditReport;
  currency: Currency;
  language: Language;
  copy: I18nCopy;
  onExportJson: () => void;
  onExportCsv: () => void;
}

export function CertificateModal({
  open,
  onClose,
  config,
  coscReport,
  currency,
  language,
  copy,
  onExportJson,
  onExportCsv,
}: CertificateModalProps) {
  if (!open) return null;

  const calibre = getCalibreById(config.calibreId);
  const metal = getCaseMetalById(config.caseMetalId);
  const dial = getDialFinishById(config.dialFinishId);
  const strap = getStrapById(config.strapId);
  const pricing = computeWatchPricing(config);
  const engravingText = sanitizeEngraving(config.engraving).trim() || 'BESPOKE PIECE UNIQUE';

  const qrContent = [
    'CHRONOS-COSC-DOSSIER',
    `SN:${config.serialNumber}`,
    `CAL:${calibre.code}`,
    `RATE:${coscReport.meanDailyRate >= 0 ? '+' : ''}${coscReport.meanDailyRate.toFixed(2)}SD`,
    `STATUS:${coscReport.coscCertified ? 'PASS' : 'CHECK'}`,
    `ENG:${engravingText}`,
  ].join('|');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.certTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="print-certificate-sheet relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[var(--gold)]/40 bg-[#faf7f0] p-6 text-[#181410] shadow-2xl sm:p-8">
        {/* Top Action Bar (Hidden in Print) */}
        <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd6c3] pb-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#181410] px-3.5 py-2 font-mono-tech text-xs font-semibold text-[#faf7f0] transition hover:bg-[#312921]"
            >
              <PrinterIcon className="h-4 w-4" />
              <span>{copy.certPrint}</span>
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c8bca3] bg-white px-3 py-2 font-mono-tech text-xs font-medium text-[#181410] transition hover:bg-[#f2ece0]"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c8bca3] bg-white px-3 py-2 font-mono-tech text-xs font-medium text-[#181410] transition hover:bg-[#f2ece0]"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.certClose}
            className="rounded-lg border border-[#c8bca3] p-1.5 text-[#3a3128] transition hover:bg-[#ede5d4]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Archival Swiss COSC Certificate Body */}
        <div className="rounded-xl border-2 border-[#b89562] bg-white p-6 sm:p-8">
          <div className="flex flex-col items-center border-b border-[#e5dcc8] pb-5 text-center">
            <CrestIcon className="h-10 w-10 text-[#9a6b35]" />
            <p className="mt-2 font-mono-tech text-[10px] font-semibold tracking-[0.3em] text-[#9a6b35] uppercase">
              CHRONOS GENÈVE • HAUTE HORLOGERIE SUISSE
            </p>
            <h2 className="mt-1 font-serif-luxury text-2xl font-bold tracking-wide text-[#14110e] sm:text-3xl">
              {copy.certTitle}
            </h2>
            <p className="mt-1 text-xs text-[#64594c]">{copy.certSubtitle}</p>
          </div>

          {/* Allocation & Calibre Specs */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-[#e7dfd0] bg-[#fbf9f4] p-4">
              <p className="font-mono-tech text-[10px] font-semibold tracking-widest text-[#8c6b3f] uppercase">
                Timepiece Specification
              </p>
              <dl className="mt-2.5 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#695e50]">Serial No.</dt>
                  <dd className="font-mono-tech font-bold text-[#be123c]">{config.serialNumber}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#695e50]">Calibre</dt>
                  <dd className="font-mono-tech font-semibold">{calibre.code} ({calibre.name})</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#695e50]">Case Metal</dt>
                  <dd className="font-medium">{language === 'vi' ? metal.nameVi : metal.nameEn}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#695e50]">Skeleton Dial</dt>
                  <dd className="font-medium">{language === 'vi' ? dial.nameVi : dial.nameEn}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#695e50]">Strap</dt>
                  <dd className="font-medium">{language === 'vi' ? strap.nameVi : strap.nameEn}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#695e50]">Caseback Engraving</dt>
                  <dd className="font-mono-tech font-bold text-[#14110e]">&ldquo;{engravingText}&rdquo;</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-lg border border-[#e7dfd0] bg-[#fbf9f4] p-4">
              <p className="font-mono-tech text-[10px] font-semibold tracking-widest text-[#8c6b3f] uppercase">
                ISO 3159 COSC Audit Summary
              </p>
              <dl className="mt-2.5 space-y-1.5 font-mono-tech text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#695e50]">Status</dt>
                  <dd className={coscReport.coscCertified ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>
                    {coscReport.coscCertified ? 'PASS • CERTIFIED' : 'REQUIRES REGULATING'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#695e50]">Mean Daily Rate</dt>
                  <dd className="font-bold">
                    {coscReport.meanDailyRate >= 0 ? '+' : ''}
                    {coscReport.meanDailyRate.toFixed(2)} s/d
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#695e50]">Greatest Spread</dt>
                  <dd>{coscReport.greatestVariation.toFixed(2)} s/d</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#695e50]">Amplitude / Beat Err</dt>
                  <dd>
                    {coscReport.averageAmplitudeDeg.toFixed(0)}° / {coscReport.beatErrorMs.toFixed(2)} ms
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#695e50]">Test Chamber</dt>
                  <dd>{coscReport.temperatureC}°C • {coscReport.powerReserveHours.toFixed(1)}h</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#695e50]">Valuation</dt>
                  <dd className="font-bold text-[#9a6b35]">{formatCurrency(pricing.totalVnd, currency)}</dd>
                </div>
              </dl>
            </div>
          </div>

          {/* 6-Position Rate Table */}
          <div className="mt-5">
            <p className="font-mono-tech text-[10px] font-semibold tracking-widest text-[#8c6b3f] uppercase">
              Individual 6-Position Rate Log (ISO 3159)
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {coscReport.positions.map((pos) => (
                <div
                  key={pos.id}
                  className="rounded border border-[#e5dcc8] bg-[#fcfbf7] p-2 text-center font-mono-tech"
                >
                  <div className="text-[10px] font-bold text-[#9a6b35]">{pos.id}</div>
                  <div className="mt-0.5 text-xs font-bold text-[#14110e]">
                    {pos.rateSecPerDay >= 0 ? '+' : ''}
                    {pos.rateSecPerDay.toFixed(2)}s
                  </div>
                  <div className="text-[10px] text-[#6b6052]">{pos.amplitudeDeg.toFixed(0)}°</div>
                </div>
              ))}
            </div>
          </div>

          {/* Pure Inline SVG QR Verification Footer (Zero innerHTML!) */}
          <div className="mt-6 flex flex-col items-center justify-between gap-4 border-t border-[#e5dcc8] pt-5 sm:flex-row">
            <div>
              <p className="font-mono-tech text-[10px] font-semibold tracking-widest text-[#8c6b3f] uppercase">
                {copy.certVerifiedBy}
              </p>
              <p className="mt-1 font-serif-luxury text-lg italic text-[#2a2219]">
                Master Watchmaker Seal • Geneva Atelier
              </p>
              <p className="mt-1 font-mono-tech text-[10px] text-[#6d6254]">
                {calibre.frequencyVph.toLocaleString('en-US')} vph • {calibre.jewels} Ruby Jewels • {calibre.components} Components
              </p>
            </div>
            <div className="shrink-0">
              <QrSvg
                value={qrContent}
                sizePx={116}
                label="COSC Authenticity Dossier QR Code"
                fgColor="#14110e"
                bgColor="#ffffff"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
