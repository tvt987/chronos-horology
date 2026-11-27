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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061610]/80 p-4 backdrop-blur-sm"
    >
      <div className="print-certificate-sheet relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[3px] border border-[#b58931]/70 bg-[#f7f3eb] p-5 text-[#171513] shadow-2xl sm:p-7">
        {/* Top Action Bar (Hidden in Print) */}
        <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-2 border-b border-[#dfd5c3] pb-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#b58931] bg-[#0d2b20] px-3.5 py-2 font-mono-tech text-xs font-semibold text-[#f7f3eb] transition hover:bg-[#143d2e]"
            >
              <PrinterIcon className="h-4 w-4 text-[#d8b263]" />
              <span>{copy.certPrint}</span>
            </button>
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#c5b59b] bg-[#fffdf9] px-3 py-2 font-mono-tech text-xs font-medium text-[#171513] transition hover:border-[#b58931]"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-[#8c661b]" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#c5b59b] bg-[#fffdf9] px-3 py-2 font-mono-tech text-xs font-medium text-[#171513] transition hover:border-[#b58931]"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-[#8c661b]" />
              <span>CSV</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.certClose}
            className="rounded-[2px] border border-[#c5b59b] bg-[#fffdf9] p-1.5 text-[#413a32] transition hover:border-[#b58931] hover:text-[#171513]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Archival Swiss COSC Certificate Sheet */}
        <div className="relative rounded-[2px] border-2 border-[#b58931] bg-[#fffdf9] p-5 sm:p-8">
          {/* Corner Ornamental Gold Hairline Ticks */}
          <span aria-hidden="true" className="pointer-events-none absolute top-2 left-2 h-3.5 w-3.5 border-t border-l border-[#b58931]" />
          <span aria-hidden="true" className="pointer-events-none absolute top-2 right-2 h-3.5 w-3.5 border-t border-r border-[#b58931]" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-2 h-3.5 w-3.5 border-b border-l border-[#b58931]" />
          <span aria-hidden="true" className="pointer-events-none absolute right-2 bottom-2 h-3.5 w-3.5 border-r border-b border-[#b58931]" />

          {/* Official Racing Emerald Maison Crest Banner */}
          <div className="flex flex-col items-center border-b border-[#dfd5c3] pb-5 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#b58931] bg-[#0d2b20]">
              <CrestIcon className="h-7 w-7 text-[#d8b263]" />
            </div>
            <p className="mt-2.5 font-mono-tech text-[10px] font-semibold tracking-[0.3em] text-[#8c661b] uppercase">
              CHRONOS GENÈVE &bull; HAUTE HORLOGERIE SUISSE
            </p>
            <h2 className="mt-1 font-serif-luxury text-2xl font-bold tracking-wide text-[#171513] sm:text-3xl">
              {copy.certTitle}
            </h2>
            <p className="mt-1 text-xs text-[#6f6559]">{copy.certSubtitle}</p>
          </div>

          {/* Allocation & Calibre Specs */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-[2px] border border-[#dfd5c3] bg-[#faf6ee] p-4">
              <p className="font-mono-tech text-[10px] font-semibold tracking-widest text-[#8c661b] uppercase">
                Timepiece Specification
              </p>
              <dl className="mt-2.5 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6f6559]">Serial No.</dt>
                  <dd className="font-mono-tech font-bold text-[#a61b38]">{config.serialNumber}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6f6559]">Calibre</dt>
                  <dd className="font-mono-tech font-semibold">{calibre.code} ({calibre.name})</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6f6559]">Case Metal</dt>
                  <dd className="font-medium">{language === 'vi' ? metal.nameVi : metal.nameEn}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6f6559]">Skeleton Dial</dt>
                  <dd className="font-medium">{language === 'vi' ? dial.nameVi : dial.nameEn}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6f6559]">Strap</dt>
                  <dd className="font-medium">{language === 'vi' ? strap.nameVi : strap.nameEn}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#6f6559]">Caseback Engraving</dt>
                  <dd className="font-mono-tech font-bold text-[#171513]">&ldquo;{engravingText}&rdquo;</dd>
                </div>
              </dl>
            </div>

            <div className="rounded-[2px] border border-[#dfd5c3] bg-[#faf6ee] p-4">
              <p className="font-mono-tech text-[10px] font-semibold tracking-widest text-[#8c661b] uppercase">
                ISO 3159 COSC Audit Summary
              </p>
              <dl className="mt-2.5 space-y-1.5 font-mono-tech text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#6f6559]">Status</dt>
                  <dd className={coscReport.coscCertified ? 'font-bold text-[#0f5c3f]' : 'font-bold text-[#a61b38]'}>
                    {coscReport.coscCertified ? 'PASS • CERTIFIED' : 'REQUIRES REGULATING'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6f6559]">Mean Daily Rate</dt>
                  <dd className="font-bold">
                    {coscReport.meanDailyRate >= 0 ? '+' : ''}
                    {coscReport.meanDailyRate.toFixed(2)} s/d
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6f6559]">Greatest Spread</dt>
                  <dd>{coscReport.greatestVariation.toFixed(2)} s/d</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6f6559]">Amplitude / Beat Err</dt>
                  <dd>
                    {coscReport.averageAmplitudeDeg.toFixed(0)}° / {coscReport.beatErrorMs.toFixed(2)} ms
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6f6559]">Test Chamber</dt>
                  <dd>{coscReport.temperatureC}°C &bull; {coscReport.powerReserveHours.toFixed(1)}h</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6f6559]">Valuation</dt>
                  <dd className="font-bold text-[#8c661b]">{formatCurrency(pricing.totalVnd, currency)}</dd>
                </div>
              </dl>
            </div>
          </div>

          {/* 6-Position Rate Table */}
          <div className="mt-5">
            <p className="font-mono-tech text-[10px] font-semibold tracking-widest text-[#8c661b] uppercase">
              Individual 6-Position Rate Log (ISO 3159)
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
              {coscReport.positions.map((pos) => (
                <div
                  key={pos.id}
                  className="rounded-[2px] border border-[#dfd5c3] bg-[#faf6ee] p-2 text-center font-mono-tech"
                >
                  <div className="text-[10px] font-bold text-[#8c661b]">{pos.id}</div>
                  <div className="mt-0.5 text-xs font-bold text-[#171513]">
                    {pos.rateSecPerDay >= 0 ? '+' : ''}
                    {pos.rateSecPerDay.toFixed(2)}s
                  </div>
                  <div className="text-[10px] text-[#6f6559]">{pos.amplitudeDeg.toFixed(0)}°</div>
                </div>
              ))}
            </div>
          </div>

          {/* Pure Inline SVG QR Verification Footer (Zero innerHTML!) */}
          <div className="mt-6 flex flex-col items-center justify-between gap-4 border-t border-[#dfd5c3] pt-5 sm:flex-row">
            <div>
              <p className="font-mono-tech text-[10px] font-semibold tracking-widest text-[#8c661b] uppercase">
                {copy.certVerifiedBy}
              </p>
              <p className="mt-1 font-serif-luxury text-xl italic text-[#0d2b20]">
                Master Watchmaker Seal &bull; Geneva Atelier
              </p>
              <p className="mt-1 font-mono-tech text-[10px] text-[#6f6559]">
                {calibre.frequencyVph.toLocaleString('en-US')} vph &bull; {calibre.jewels} Ruby Jewels &bull; {calibre.components} Components
              </p>
            </div>
            <div className="shrink-0 rounded-[2px] border border-[#b58931]/55 bg-white p-1.5">
              <QrSvg
                value={qrContent}
                sizePx={116}
                label="COSC Authenticity Dossier QR Code"
                fgColor="#0d2b20"
                bgColor="#ffffff"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CertificateModal;
