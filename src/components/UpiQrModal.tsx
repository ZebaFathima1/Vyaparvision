import { Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { Copy, ExternalLink, QrCode, Settings, X } from 'lucide-react';
import { buildUpiPaymentUrl, isValidUpiId } from '../lib/upi';
import { formatINRFromPaise } from '../lib/utils';
import { useAppStore } from '../store/useAppStore';

interface UpiQrModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  amountPaise: number;
  note?: string;
}

export function UpiQrModal({ open, onClose, title, subtitle, amountPaise, note }: UpiQrModalProps) {
  const { workspace, pushToast } = useAppStore();
  if (!open) return null;

  const upiId = workspace.business.upiId?.trim() || '';
  const hasValidUpi = isValidUpiId(upiId);
  const upiUrl = hasValidUpi
    ? buildUpiPaymentUrl({
        upiId,
        payeeName: workspace.business.name,
        amountPaise,
        note: note || `Payment to ${workspace.business.name}`,
      })
    : '';

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      pushToast({ variant: 'success', title: `${label} copied` });
    } catch {
      pushToast({ variant: 'warning', title: 'Copy failed', description: 'Please copy manually.' });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm no-print">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42] shadow-2xl p-6 space-y-5 text-center"
      >
        <div className="flex items-start justify-between gap-2 text-left">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#2553EB] flex items-center gap-1">
              <QrCode className="h-3.5 w-3.5" />
              <span>Instant UPI Payment</span>
            </p>
            <h4 className="font-display font-extrabold text-lg text-[#0E1322] dark:text-white mt-0.5">{title}</h4>
            {subtitle && <p className="text-xs text-[#64748B]">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close UPI QR modal"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F5F6F8] dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#F5F6F8] dark:bg-[#0D111A] border border-[#E5E7EB] dark:border-[#252D42] p-5 flex flex-col items-center gap-3">
          {hasValidUpi ? (
            <>
              <div className="p-3 bg-white rounded-2xl shadow-sm border border-[#E5E7EB]">
                <QRCodeSVG value={upiUrl} size={184} level="M" fgColor="#0E1322" />
              </div>
              <div>
                <p className="font-mono font-extrabold text-2xl text-[#0E1322] dark:text-[#FBBF24] tabular-nums">
                  {formatINRFromPaise(amountPaise)}
                </p>
                <p className="text-xs font-mono text-[#64748B] mt-0.5">{upiId}</p>
              </div>
              <p className="text-[11px] text-[#64748B]">Scan with GPay, PhonePe, Paytm, or BHIM</p>
            </>
          ) : (
            <div className="py-4 space-y-3">
              <p className="text-sm font-semibold text-[#0E1322] dark:text-white">No Shop UPI ID saved yet</p>
              <p className="text-xs text-[#64748B]">
                Add your UPI ID (like <span className="font-mono">yourshop@upi</span>) in Business Settings to show scannable QR codes on bills and WhatsApp reminders.
              </p>
              <Link
                to="/settings"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0E1322] text-[#FBBF24] text-xs font-bold hover:bg-[#2553EB] hover:text-white"
              >
                <Settings className="h-3.5 w-3.5" />
                <span>Add UPI ID in Settings</span>
              </Link>
            </div>
          )}
        </div>

        {hasValidUpi && (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => copyText(upiId, 'UPI ID')}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#E5E7EB] dark:border-[#252D42] text-xs font-semibold hover:border-[#2553EB]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy UPI ID</span>
            </button>
            <a
              href={upiUrl}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#2553EB] text-white text-xs font-bold hover:bg-[#0E1322]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open UPI App</span>
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
