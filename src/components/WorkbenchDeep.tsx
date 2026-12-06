import { Suspense, lazy, memo, startTransition, useState } from 'react';
import { WatchmakerTimegrapher } from './WatchmakerTimegrapher';
import type { I18nCopy } from '../data/i18n';
import type {
  CalibreId,
  CaseMetalId,
  ChronographLap,
  CoscAuditReport,
  Currency,
  Language,
  ThermalChamberC,
  VaultBuild,
  WatchConfiguration,
} from '../types/horology';

const ChronometerLab = lazy(() => import('./ChronometerLab'));
const IsochronismTorqueLab = lazy(() => import('./IsochronismTorqueLab'));
const AuctionProvenancePanel = lazy(() => import('./AuctionProvenancePanel'));
const CalibreSpecsSection = lazy(() =>
  import('./CalibreSpecsSection').then((m) => ({ default: m.CalibreSpecsSection })),
);

export type WorkbenchLabTabId =
  | 'timegrapher'
  | 'chronometer'
  | 'isochronism'
  | 'provenance'
  | 'specifications';

export interface WorkbenchDeepProps {
  activeTab?: WorkbenchLabTabId;
  onSelectTab?: (tab: WorkbenchLabTabId) => void;
  calibreId: CalibreId;
  activeCaseMetalId: CaseMetalId;
  serialNumber: string;
  powerReserveHours: number;
  onChangePowerReserve: (hours: number) => void;
  onWindCrown: () => void;
  temperatureC: ThermalChamberC;
  onChangeTemperature: (temp: ThermalChamberC) => void;
  coscReport: CoscAuditReport;
  laps: ChronographLap[];
  onBeatErrorChange: (beatErrorMs: number) => void;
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

const LAB_TABS: ReadonlyArray<{
  id: WorkbenchLabTabId;
  labelEn: string;
  labelVi: string;
}> = [
  { id: 'timegrapher', labelEn: 'Witschi Timegrapher', labelVi: 'Máy Đo Witschi' },
  { id: 'chronometer', labelEn: 'COSC Chronometer', labelVi: 'Kiểm Định COSC' },
  { id: 'isochronism', labelEn: 'Isochronism & Torque', labelVi: 'Đẳng Thời & Mô-Men' },
  { id: 'provenance', labelEn: 'Auction Provenance', labelVi: 'Phả Hệ Đấu Giá' },
  { id: 'specifications', labelEn: 'Calibres & Vault', labelVi: 'Bộ Máy & Két Sắt' },
];

export const WorkbenchDeep = memo(function WorkbenchDeep({
  activeTab: controlledTab,
  onSelectTab,
  calibreId,
  activeCaseMetalId,
  serialNumber,
  powerReserveHours,
  onChangePowerReserve,
  onWindCrown,
  temperatureC,
  onChangeTemperature,
  coscReport,
  laps,
  onBeatErrorChange,
  onSelectCalibre,
  vault,
  onLoadVaultBuild,
  onDeleteVaultBuild,
  onExportCurrentJson,
  onExportCurrentCsv,
  currency,
  language,
  copy,
}: WorkbenchDeepProps) {
  const [internalTab, setInternalTab] = useState<WorkbenchLabTabId>('timegrapher');
  const activeTab = controlledTab ?? internalTab;

  const handleSelect = (next: WorkbenchLabTabId) => {
    startTransition(() => {
      if (onSelectTab) {
        onSelectTab(next);
      } else {
        setInternalTab(next);
      }
    });
  };

  return (
    <div id="workbench-deep-anchor" data-testid="workbench-deep-root" className="min-h-[1040px]">
      <div className="border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6 lg:px-8">
          <span className="font-mono-tech text-[9.5px] font-semibold tracking-[0.2em] uppercase text-[var(--gold-text)]">
            {language === 'vi'
              ? 'PHÒNG THÍ NGHIỆM ĐỒNG HỒ GENÈVE'
              : 'GENEVA HOROLOGY METROLOGY SUITE'}
          </span>
          <div
            role="tablist"
            aria-label="Geneva Horology Metrology Labs"
            className="flex flex-wrap items-center gap-1.5"
          >
            {LAB_TABS.map((tab) => {
              const isSelected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`workbench-tab-${tab.id}`}
                  onClick={() => handleSelect(tab.id)}
                  className={`rounded-[2px] border px-3 py-1.5 font-mono-tech text-[10px] font-semibold tracking-wider uppercase transition ${
                    isSelected
                      ? 'border-[#b58931] bg-[#0d2b20] text-[#f7f3eb]'
                      : 'border-[var(--border)] bg-[var(--bg)] text-[var(--ink-secondary)] hover:border-[var(--gold)] hover:text-[var(--ink)]'
                  }`}
                >
                  {language === 'vi' ? tab.labelVi : tab.labelEn}
                  {tab.id === 'specifications' && vault.length > 0 ? ` (${vault.length})` : ''}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="min-h-[960px] border-t border-[var(--border)] bg-[var(--bg)] py-16 text-center font-mono-tech text-xs text-[var(--muted)]">
            {language === 'vi'
              ? 'ĐANG MỞ PHÒNG ĐO KIỂM CHUYÊN SÂU...'
              : 'LOADING HOROLOGY METROLOGY MODULE...'}
          </div>
        }
      >
        {activeTab === 'timegrapher' && (
          <WatchmakerTimegrapher
            calibreId={calibreId}
            powerReserveHours={powerReserveHours}
            temperatureC={temperatureC}
            language={language}
            copy={copy}
            onBeatErrorChange={onBeatErrorChange}
          />
        )}

        {activeTab === 'chronometer' && (
          <ChronometerLab
            calibreId={calibreId}
            powerReserveHours={powerReserveHours}
            onChangePowerReserve={onChangePowerReserve}
            onWindCrown={onWindCrown}
            temperatureC={temperatureC}
            onChangeTemperature={onChangeTemperature}
            coscReport={coscReport}
            laps={laps}
            language={language}
            copy={copy}
          />
        )}

        {activeTab === 'isochronism' && (
          <IsochronismTorqueLab calibreId={calibreId} language={language} />
        )}

        {activeTab === 'provenance' && (
          <AuctionProvenancePanel
            calibreId={calibreId}
            activeCaseMetalId={activeCaseMetalId}
            serialNumber={serialNumber}
            language={language}
          />
        )}

        {activeTab === 'specifications' && (
          <CalibreSpecsSection
            activeCalibreId={calibreId}
            onSelectCalibre={onSelectCalibre}
            vault={vault}
            onLoadVaultBuild={onLoadVaultBuild}
            onDeleteVaultBuild={onDeleteVaultBuild}
            onExportCurrentJson={onExportCurrentJson}
            onExportCurrentCsv={onExportCurrentCsv}
            currency={currency}
            language={language}
            copy={copy}
          />
        )}
      </Suspense>
    </div>
  );
});

export default WorkbenchDeep;
