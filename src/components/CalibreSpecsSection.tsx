import {
  CALIBRES,
  getCalibreById,
  getCaseMetalById,
  getDialFinishById,
  getStrapById,
} from '../data/horologyCatalog';
import type { I18nCopy } from '../data/i18n';
import { formatCurrency } from '../engines/boutiqueEngine';
import type {
  CalibreId,
  Currency,
  Language,
  VaultBuild,
  WatchConfiguration,
} from '../types/horology';
import { DownloadIcon, TrashIcon, VaultIcon } from './Icons';

interface CalibreSpecsSectionProps {
  activeCalibreId: CalibreId;
  onSelectCalibre: (id: CalibreId) => void;
  vault: VaultBuild[];
  onLoadVaultBuild: (config: WatchConfiguration) => void;
  onDeleteVaultBuild: (id: string) => void;
  onExportCurrentJson: () => void;
  onExportCurrentCsv: () => void;
  currency: Currency;
  language: Language;
  copy: I18nCopy;
}

const ROMAN_NUMERALS = ['I', 'II', 'III'] as const;

export function CalibreSpecsSection({
  activeCalibreId,
  onSelectCalibre,
  vault,
  onLoadVaultBuild,
  onDeleteVaultBuild,
  onExportCurrentJson,
  onExportCurrentCsv,
  currency,
  language,
  copy,
}: CalibreSpecsSectionProps) {
  return (
    <>
      {/* Section: Three Flagship Manufacture Calibre Catalogue Plates */}
      <section
        id="specifications"
        className="scroll-mt-28 border-t border-[var(--border)] bg-[var(--bg)] py-16 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
            <div className="flex items-center gap-3">
              <span className="h-px w-8 bg-[var(--gold)] sm:w-12" aria-hidden="true" />
              <p className="font-mono-tech text-[10px] font-semibold tracking-[0.26em] text-[var(--gold-text)] uppercase">
                {copy.specsBadge}
              </p>
              <span className="h-px w-8 bg-[var(--gold)] sm:w-12" aria-hidden="true" />
            </div>
            <h2 className="mt-3 font-serif-luxury text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-5xl">
              {copy.specsTitle}
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--muted)]">
              {copy.specsSubtitle}
            </p>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {CALIBRES.map((cal, idx) => {
              const isSelected = cal.id === activeCalibreId;
              return (
                <article
                  key={cal.id}
                  className={`maison-folio flex flex-col justify-between overflow-hidden rounded-[2px] border transition ${
                    isSelected
                      ? 'border-[#b58931] bg-[var(--surface)] ring-1 ring-[#b58931]/40'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div>
                    {/* Catalogue Plate Crown Header */}
                    <div
                      className={`border-b px-6 py-5 transition ${
                        isSelected
                          ? 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]'
                          : 'border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--ink)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`font-mono-tech text-[10px] font-semibold tracking-[0.22em] uppercase ${
                            isSelected ? 'text-[#d8b263]' : 'text-[var(--gold-text)]'
                          }`}
                        >
                          NO. {ROMAN_NUMERALS[idx] ?? idx + 1} &bull; {cal.code}
                        </span>
                        <span
                          className={`rounded-[2px] border px-2 py-0.5 font-mono-tech text-[9.5px] ${
                            isSelected
                              ? 'border-[#b58931]/55 text-[#e8d9b5]'
                              : 'border-[var(--border)] text-[var(--muted)]'
                          }`}
                        >
                          {cal.frequencyHz.toFixed(0)} Hz &bull; {cal.frequencyVph.toLocaleString('en-US')} vph
                        </span>
                      </div>

                      <h3
                        className={`mt-3 font-serif-luxury text-2xl font-semibold ${
                          isSelected ? 'text-[#fffdf9]' : 'text-[var(--ink)]'
                        }`}
                      >
                        {cal.name}
                      </h3>
                      <p
                        className={`mt-1 text-xs leading-relaxed ${
                          isSelected ? 'text-[#d1c9b8]' : 'text-[var(--muted)]'
                        }`}
                      >
                        {language === 'vi' ? cal.subtitleVi : cal.subtitleEn}
                      </p>
                    </div>

                    {/* Specification Ledger */}
                    <dl className="divide-y divide-[var(--border)]/70 px-6 py-3 font-mono-tech text-xs">
                      <div className="flex justify-between py-2.5">
                        <dt className="text-[var(--muted)]">Power Reserve</dt>
                        <dd className="font-semibold text-[var(--ink)]">{cal.powerReserveHours} hours</dd>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <dt className="text-[var(--muted)]">Components / Jewels</dt>
                        <dd className="font-semibold text-[var(--ink)]">
                          {cal.components} / {cal.jewels} rubies
                        </dd>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <dt className="text-[var(--muted)]">Case Diameter</dt>
                        <dd className="font-semibold text-[var(--ink)]">
                          {cal.diameterMm.toFixed(1)} &times; {cal.thicknessMm.toFixed(1)} mm
                        </dd>
                      </div>
                      <div className="flex justify-between py-2.5">
                        <dt className="text-[var(--muted)]">Water Resistance</dt>
                        <dd className="font-semibold text-[var(--ink)]">{cal.waterResistanceM} m</dd>
                      </div>
                      <div className="flex justify-between gap-3 py-2.5">
                        <dt className="text-[var(--muted)]">Escapement</dt>
                        <dd className="max-w-[60%] text-right font-medium text-[var(--ink-secondary)]">
                          {language === 'vi' ? cal.escapementTypeVi : cal.escapementTypeEn}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-elevated)] px-6 py-4">
                    <div>
                      <p className="font-mono-tech text-[9.5px] tracking-wider uppercase text-[var(--muted)]">
                        Base Valuation
                      </p>
                      <p className="mt-0.5 font-mono-tech text-sm font-bold text-[var(--gold-text)]">
                        {formatCurrency(cal.basePriceVnd, currency)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCalibre(cal.id);
                        document.getElementById('atelier-stage')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className={`rounded-[2px] border px-3.5 py-2 font-mono-tech text-[11px] font-semibold tracking-wider transition ${
                        isSelected
                          ? 'border-[#b58931] bg-[#0d2b20] text-[#ebd39c]'
                          : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--gold)] hover:text-[var(--gold-text)]'
                      }`}
                    >
                      {isSelected
                        ? language === 'vi'
                          ? 'Đang Trình Diễn'
                          : 'Active in 3D'
                        : language === 'vi'
                          ? 'Chọn Bộ Máy'
                          : 'Mount Calibre'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Section: Persistent Private Geneva Collector Vault */}
      <section
        id="collector-vault"
        className="scroll-mt-28 border-t border-[var(--border)] bg-[var(--bg-subtle)] py-16 lg:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-5 border-b border-[var(--border)] pb-6 sm:flex-row sm:items-end">
            <div>
              <div className="flex items-center gap-3">
                <span className="h-px w-6 bg-[var(--gold)]" aria-hidden="true" />
                <p className="font-mono-tech text-[10px] font-semibold tracking-[0.26em] text-[var(--gold-text)] uppercase">
                  {copy.vaultBadge}
                </p>
              </div>
              <h2 className="mt-2 font-serif-luxury text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
                {copy.vaultTitle}
              </h2>
              <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
                {copy.vaultSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onExportCurrentJson}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 font-mono-tech text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold-text)]"
              >
                <DownloadIcon className="h-3.5 w-3.5 text-[var(--gold)]" />
                <span>{copy.exportJson}</span>
              </button>
              <button
                type="button"
                onClick={onExportCurrentCsv}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 font-mono-tech text-[11px] font-semibold text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold-text)]"
              >
                <DownloadIcon className="h-3.5 w-3.5 text-[var(--gold)]" />
                <span>{copy.exportCsv}</span>
              </button>
            </div>
          </div>

          {vault.length === 0 ? (
            <div className="mt-8 flex flex-col items-center justify-center rounded-[2px] border border-dashed border-[var(--gold)]/60 bg-[var(--surface)] px-6 py-14 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--gold)]/45 bg-[var(--bg)]">
                <VaultIcon className="h-6 w-6 text-[var(--gold-text)]" />
              </div>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-[var(--muted)]">
                {copy.vaultEmpty}
              </p>
            </div>
          ) : (
            <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {vault.map((item) => {
                const cal = getCalibreById(item.config.calibreId);
                const metal = getCaseMetalById(item.config.caseMetalId);
                const dial = getDialFinishById(item.config.dialFinishId);
                const strap = getStrapById(item.config.strapId);
                return (
                  <div
                    key={item.id}
                    className="maison-folio flex flex-col justify-between rounded-[2px] border border-[var(--border)] border-t-2 border-t-[var(--gold)] bg-[var(--surface)] p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech text-xs font-bold tracking-wider text-[var(--gold-text)]">
                          {item.config.serialNumber}
                        </span>
                        <span
                          className={`rounded-[2px] border px-2 py-0.5 font-mono-tech text-[10px] font-semibold ${
                            item.coscCertified
                              ? 'border-[var(--pass-border)] bg-[var(--pass-bg)] text-[var(--pass-ink)]'
                              : 'border-[var(--ruby)]/50 bg-[var(--ruby-soft)] text-[var(--ruby)]'
                          }`}
                        >
                          {item.coscMeanRate >= 0 ? '+' : ''}
                          {item.coscMeanRate.toFixed(2)} s/d
                        </span>
                      </div>

                      <h3 className="mt-2.5 font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
                        {cal.name}
                      </h3>

                      <div className="mt-3 space-y-1 text-xs text-[var(--muted)]">
                        <p>{language === 'vi' ? metal.nameVi : metal.nameEn}</p>
                        <p>{language === 'vi' ? dial.nameVi : dial.nameEn}</p>
                        <p>{language === 'vi' ? strap.nameVi : strap.nameEn}</p>
                        {item.config.engraving && (
                          <p className="pt-1 font-mono-tech text-[11px] font-medium text-[var(--ink-secondary)]">
                            &ldquo;{item.config.engraving}&rdquo;
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-[var(--border)] pt-3.5">
                      <span className="font-mono-tech text-xs font-bold text-[var(--ink)]">
                        {formatCurrency(item.totalPriceVnd, currency)}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onLoadVaultBuild(item.config);
                            document.getElementById('atelier-stage')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className="rounded-[2px] border border-[#b58931] bg-[#0d2b20] px-2.5 py-1.5 font-mono-tech text-[10.5px] font-semibold text-[#f7f3eb] transition hover:bg-[#143d2e]"
                        >
                          {copy.vaultLoad}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVaultBuild(item.id)}
                          aria-label={copy.vaultDelete}
                          className="rounded-[2px] border border-[var(--border)] p-1.5 text-[var(--muted)] transition hover:border-[var(--ruby)] hover:text-[var(--ruby)]"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
