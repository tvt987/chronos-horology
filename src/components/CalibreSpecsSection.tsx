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
      {/* Section: Three Flagship Calibre Architectures */}
      <section
        id="specifications"
        className="border-t border-[var(--border)] bg-[var(--bg)] py-14 lg:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="font-mono-tech text-[11px] font-semibold tracking-[0.22em] text-[var(--gold)] uppercase">
              {copy.specsBadge}
            </p>
            <h2 className="mt-2 font-serif-luxury text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
              {copy.specsTitle}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
              {copy.specsSubtitle}
            </p>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {CALIBRES.map((cal) => {
              const isSelected = cal.id === activeCalibreId;
              return (
                <article
                  key={cal.id}
                  className={`flex flex-col justify-between rounded-xl border p-6 transition ${
                    isSelected
                      ? 'border-[var(--gold)] bg-[var(--surface-elevated)] shadow-lg shadow-black/20'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono-tech text-[11px] font-semibold tracking-wider text-[var(--gold)]">
                        {cal.code}
                      </span>
                      <span className="rounded-full border border-[var(--border)] px-2.5 py-0.5 font-mono-tech text-[10px] text-[var(--muted)]">
                        {cal.frequencyHz.toFixed(0)} Hz • {cal.frequencyVph.toLocaleString('en-US')} vph
                      </span>
                    </div>

                    <h3 className="mt-3 font-serif-luxury text-2xl font-semibold text-[var(--ink)]">
                      {cal.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                      {language === 'vi' ? cal.subtitleVi : cal.subtitleEn}
                    </p>

                    <dl className="mt-5 space-y-2 border-t border-[var(--border)] pt-4 font-mono-tech text-xs">
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Power Reserve</dt>
                        <dd className="font-semibold text-[var(--ink)]">{cal.powerReserveHours} hours</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Components / Jewels</dt>
                        <dd className="font-semibold text-[var(--ink)]">
                          {cal.components} / {cal.jewels} rubies
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Case Diameter</dt>
                        <dd className="font-semibold text-[var(--ink)]">
                          {cal.diameterMm.toFixed(1)} × {cal.thicknessMm.toFixed(1)} mm
                        </dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Water Resistance</dt>
                        <dd className="font-semibold text-[var(--ink)]">{cal.waterResistanceM} m</dd>
                      </div>
                      <div className="flex justify-between">
                        <dt className="text-[var(--muted)]">Escapement</dt>
                        <dd className="max-w-[58%] text-right font-medium text-[var(--ink-secondary)]">
                          {language === 'vi' ? cal.escapementTypeVi : cal.escapementTypeEn}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="mt-6 flex items-center justify-between border-t border-[var(--border)] pt-4">
                    <div>
                      <p className="font-mono-tech text-[10px] uppercase text-[var(--muted)]">Base Valuation</p>
                      <p className="font-mono-tech text-sm font-bold text-[var(--gold-bright)]">
                        {formatCurrency(cal.basePriceVnd, currency)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectCalibre(cal.id);
                        document.getElementById('atelier-stage')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className={`rounded-lg px-3.5 py-2 font-mono-tech text-xs font-semibold transition ${
                        isSelected
                          ? 'bg-[var(--gold)] text-[#08090c]'
                          : 'border border-[var(--border-strong)] text-[var(--ink)] hover:border-[var(--gold)] hover:text-[var(--gold)]'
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

      {/* Section: Persistent Collector Vault */}
      <section
        id="collector-vault"
        className="border-t border-[var(--border)] bg-[var(--bg-subtle)] py-14 lg:py-20"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono-tech text-[11px] font-semibold tracking-[0.22em] text-[var(--gold)] uppercase">
                {copy.vaultBadge}
              </p>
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 font-mono-tech text-xs font-medium text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold)]"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                <span>{copy.exportJson}</span>
              </button>
              <button
                type="button"
                onClick={onExportCurrentCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 font-mono-tech text-xs font-medium text-[var(--ink)] transition hover:border-[var(--gold)] hover:text-[var(--gold)]"
              >
                <DownloadIcon className="h-3.5 w-3.5" />
                <span>{copy.exportCsv}</span>
              </button>
            </div>
          </div>

          {vault.length === 0 ? (
            <div className="mt-8 flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-6 py-12 text-center">
              <VaultIcon className="h-9 w-9 text-[var(--muted)]" />
              <p className="mt-3 max-w-md text-sm text-[var(--muted)]">{copy.vaultEmpty}</p>
            </div>
          ) : (
            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {vault.map((item) => {
                const cal = getCalibreById(item.config.calibreId);
                const metal = getCaseMetalById(item.config.caseMetalId);
                const dial = getDialFinishById(item.config.dialFinishId);
                const strap = getStrapById(item.config.strapId);
                return (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-tech text-xs font-bold text-[var(--gold)]">
                          {item.config.serialNumber}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono-tech text-[10px] font-semibold ${
                            item.coscCertified
                              ? 'bg-emerald-500/10 text-emerald-400'
                              : 'bg-[var(--ruby-soft)] text-[var(--ruby)]'
                          }`}
                        >
                          {item.coscMeanRate >= 0 ? '+' : ''}
                          {item.coscMeanRate.toFixed(2)} s/d
                        </span>
                      </div>

                      <h3 className="mt-2 font-serif-luxury text-xl font-semibold text-[var(--ink)]">
                        {cal.name}
                      </h3>

                      <div className="mt-3 space-y-1 text-xs text-[var(--muted)]">
                        <p>{language === 'vi' ? metal.nameVi : metal.nameEn}</p>
                        <p>{language === 'vi' ? dial.nameVi : dial.nameEn}</p>
                        <p>{language === 'vi' ? strap.nameVi : strap.nameEn}</p>
                        {item.config.engraving && (
                          <p className="font-mono-tech text-[11px] text-[var(--ink-secondary)]">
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
                          className="rounded-md bg-[var(--gold-soft)] px-2.5 py-1.5 font-mono-tech text-[11px] font-semibold text-[var(--gold-bright)] transition hover:bg-[var(--gold)] hover:text-[#08090c]"
                        >
                          {copy.vaultLoad}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteVaultBuild(item.id)}
                          aria-label={copy.vaultDelete}
                          className="rounded-md border border-[var(--border)] p-1.5 text-[var(--muted)] transition hover:border-[var(--ruby)] hover:text-[var(--ruby)]"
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
