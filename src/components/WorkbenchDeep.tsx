import { AuctionProvenancePanel } from './AuctionProvenancePanel';
import { CalibreSpecsSection } from './CalibreSpecsSection';
import { ChronometerLab } from './ChronometerLab';
import { IsochronismTorqueLab } from './IsochronismTorqueLab';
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

export interface WorkbenchDeepProps {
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

export function WorkbenchDeep({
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
  return (
    <div data-testid="workbench-deep-root">
      <WatchmakerTimegrapher
        calibreId={calibreId}
        powerReserveHours={powerReserveHours}
        temperatureC={temperatureC}
        language={language}
        copy={copy}
        onBeatErrorChange={onBeatErrorChange}
      />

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

      <IsochronismTorqueLab
        calibreId={calibreId}
        language={language}
      />

      <AuctionProvenancePanel
        calibreId={calibreId}
        activeCaseMetalId={activeCaseMetalId}
        serialNumber={serialNumber}
        language={language}
      />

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
    </div>
  );
}

export default WorkbenchDeep;
