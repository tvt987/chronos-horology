import { useState } from 'react';
import {
  COLLECTOR_DEPOSIT_VND,
  ENTERPRISE_LICENSE_VND,
  VIETQR_ACCOUNT,
  getCalibreById,
} from '../data/horologyCatalog';
import type { I18nCopy } from '../data/i18n';
import { formatCurrency } from '../engines/boutiqueEngine';
import {
  buildLiveVietQrImageUrl,
  buildVietQrPayload,
} from '../engines/vietQr';
import type {
  Currency,
  SettlementMode,
  WatchConfiguration,
} from '../types/horology';
import { CloseIcon, CopyIcon, ShieldCheckIcon } from './Icons';
import { QrSvg } from './QrSvg';

interface CheckoutModalProps {
  open: boolean;
  onClose: () => void;
  config: WatchConfiguration;
  currency: Currency;
  copy: I18nCopy;
}

export function CheckoutModal({
  open,
  onClose,
  config,
  currency,
  copy,
}: CheckoutModalProps) {
  const [mode, setMode] = useState<SettlementMode>('enterprise-license');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);

  if (!open) return null;

  const calibre = getCalibreById(config.calibreId);
  const amountVnd =
    mode === 'enterprise-license' ? ENTERPRISE_LICENSE_VND : COLLECTOR_DEPOSIT_VND;
  const memo =
    mode === 'enterprise-license'
      ? `CHRONOS LICENSE ${config.serialNumber}`
      : `CHRONOS DEPOSIT ${config.serialNumber}`;

  const liveQrUrl = buildLiveVietQrImageUrl(amountVnd, memo, 'compact2');
  const emvPayload = buildVietQrPayload(amountVnd, memo);

  const handleCopy = (field: string, value: string) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(value).catch(() => {});
    }
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 1800);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.checkoutTitle}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[var(--gold)]/40 bg-[var(--surface)] p-6 text-[var(--ink)] shadow-2xl sm:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
          <div>
            <p className="font-mono-tech text-[10px] font-semibold tracking-[0.22em] text-[var(--gold)] uppercase">
              MBBANK VIETQR • NAPAS 247 LIVE SETTLEMENT
            </p>
            <h2 className="mt-1 font-serif-luxury text-2xl font-semibold text-[var(--ink)] sm:text-3xl">
              {copy.checkoutTitle}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
              {copy.checkoutSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.certClose}
            className="rounded-lg border border-[var(--border)] p-1.5 text-[var(--muted)] transition hover:border-[var(--gold)] hover:text-[var(--ink)]"
          >
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Settlement Mode Selector */}
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setMode('enterprise-license');
              setConfirmed(false);
            }}
            className={`rounded-xl border p-4 text-left transition ${
              mode === 'enterprise-license'
                ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] font-bold tracking-wider uppercase text-[var(--gold)]">
                FLAGSHIP SOURCE
              </span>
              <span className="font-mono-tech text-sm font-bold text-[var(--ink)]">
                {formatCurrency(ENTERPRISE_LICENSE_VND, currency)}
              </span>
            </div>
            <p className="mt-1.5 font-serif-luxury text-lg font-semibold text-[var(--ink)]">
              {copy.modeEnterpriseTitle}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">{copy.modeEnterpriseDesc}</p>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('collector-deposit');
              setConfirmed(false);
            }}
            className={`rounded-xl border p-4 text-left transition ${
              mode === 'collector-deposit'
                ? 'border-[var(--gold)] bg-[var(--gold-soft)]'
                : 'border-[var(--border)] bg-[var(--bg-subtle)] hover:border-[var(--border-strong)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-mono-tech text-[10px] font-bold tracking-wider uppercase text-[var(--gold)]">
                ALLOCATION SLOT
              </span>
              <span className="font-mono-tech text-sm font-bold text-[var(--ink)]">
                {formatCurrency(COLLECTOR_DEPOSIT_VND, currency)}
              </span>
            </div>
            <p className="mt-1.5 font-serif-luxury text-lg font-semibold text-[var(--ink)]">
              {copy.modeDepositTitle}
            </p>
            <p className="mt-1 text-xs text-[var(--muted)]">{copy.modeDepositDesc}</p>
          </button>
        </div>

        {/* Live VietQR Image + Bank Coordinates */}
        <div className="mt-5 grid gap-5 md:grid-cols-12">
          {/* Official Live MBBank VietQR */}
          <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--border)] bg-white p-4 text-center md:col-span-6">
            <img
              data-testid="live-vietqr-img"
              src={liveQrUrl}
              alt={`Live MBBank VietQR for ${amountVnd} VND`}
              className="mx-auto max-h-[300px] w-auto rounded-lg object-contain"
              loading="eager"
              decoding="async"
            />
            <p className="mt-2 font-mono-tech text-[10px] font-semibold text-[#334155]">
              {copy.liveQrLabel}
            </p>
          </div>

          {/* Bank Details + Offline EMVCo SVG QR */}
          <div className="flex flex-col justify-between gap-4 md:col-span-6">
            <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-4">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--muted)]">{copy.bankLabel}</span>
                <span className="font-mono-tech font-semibold text-[var(--ink)]">
                  {VIETQR_ACCOUNT.bankShort} (BIN {VIETQR_ACCOUNT.bankBin})
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--muted)]">{copy.accountNumberLabel}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-sm font-bold text-[var(--gold-bright)]">
                    {VIETQR_ACCOUNT.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('acct', VIETQR_ACCOUNT.accountNumber)}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-0.5 font-mono-tech text-[10px] text-[var(--ink)] hover:border-[var(--gold)]"
                  >
                    <CopyIcon className="h-3 w-3" />
                    <span>{copiedField === 'acct' ? copy.copiedBtn : copy.copyBtn}</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--muted)]">{copy.accountHolderLabel}</span>
                <span className="font-mono-tech font-semibold text-[var(--ink)]">
                  {VIETQR_ACCOUNT.accountHolder}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--muted)]">{copy.amountLabel}</span>
                <span className="font-mono-tech text-sm font-bold text-emerald-400">
                  {formatCurrency(amountVnd, 'VND')}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 text-xs">
                <span className="text-[var(--muted)]">{copy.transferMemoLabel}</span>
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-[11px] font-semibold text-[var(--ink)]">
                    {memo}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('memo', memo)}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-strong)] px-2 py-0.5 font-mono-tech text-[10px] text-[var(--ink)] hover:border-[var(--gold)]"
                  >
                    <CopyIcon className="h-3 w-3" />
                    <span>{copiedField === 'memo' ? copy.copiedBtn : copy.copyBtn}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Compact Offline EMVCo CRC-16 Verification QR */}
            <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3">
              <QrSvg
                value={emvPayload}
                sizePx={74}
                label="Offline EMVCo VietQR Payload"
              />
              <div className="min-w-0 text-xs">
                <p className="font-mono-tech text-[10px] font-semibold text-[var(--gold)] uppercase">
                  {copy.offlineQrLabel}
                </p>
                <p className="mt-1 truncate font-mono-tech text-[11px] text-[var(--muted)]">
                  {calibre.code} • {config.serialNumber}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                  ISO/IEC 13239 CRC-16 Verified
                </p>
              </div>
            </div>

            {/* Confirmation Button */}
            {confirmed ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
                <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{copy.paymentConfirmedMsg}</p>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmed(true)}
                className="w-full rounded-xl bg-[var(--gold)] px-4 py-3 font-mono-tech text-xs font-bold tracking-wider text-[#08090c] uppercase transition hover:bg-[var(--gold-bright)]"
              >
                {copy.confirmPaymentBtn}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
