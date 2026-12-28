import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Printer, X } from 'lucide-react';
import { buildUpiPaymentUrl, isValidUpiId } from '../lib/upi';
import { formatINRFromPaise, formatISTDate, formatISTTime } from '../lib/utils';
import { useAppStore } from '../store/useAppStore';
import type { PaymentMethod } from '../types/domain';

interface ThermalReceiptItem {
  name: string;
  quantity: number;
  unitPricePaise: number;
}

interface ThermalReceiptModalProps {
  open: boolean;
  onClose: () => void;
  receiptNumber: string;
  dateIso: string;
  customerName?: string;
  paymentMethod: PaymentMethod;
  discountPaise: number;
  gstRatePct: number;
  items: ThermalReceiptItem[];
}

export function ThermalReceiptModal({
  open,
  onClose,
  receiptNumber,
  dateIso,
  customerName,
  paymentMethod,
  discountPaise,
  gstRatePct,
  items,
}: ThermalReceiptModalProps) {
  const { workspace } = useAppStore();
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>('80mm');

  if (!open) return null;

  const subtotalPaise = items.reduce((acc, i) => acc + i.quantity * i.unitPricePaise, 0);
  const taxablePaise = Math.max(0, subtotalPaise - discountPaise);
  const gstPaise = gstRatePct > 0 ? Math.round((taxablePaise * gstRatePct) / 100) : 0;
  const grandTotalPaise = taxablePaise + gstPaise;
  const upiId = workspace.business.upiId?.trim() || '';
  const hasUpi = isValidUpiId(upiId) && grandTotalPaise > 0;
  const upiUrl = hasUpi
    ? buildUpiPaymentUrl({
        upiId,
        payeeName: workspace.business.name,
        amountPaise: grandTotalPaise,
        note: `Receipt ${receiptNumber}`,
      })
    : '';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm overflow-y-auto">
      <div className="w-full max-w-md rounded-3xl bg-[#F5F6F8] dark:bg-[#111520] border border-[#E5E7EB] dark:border-[#252D42] shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 no-print">
          <div>
            <h4 className="font-display font-extrabold text-base text-[#0E1322] dark:text-white">Thermal Receipt Preview</h4>
            <p className="text-[11px] text-[#64748B]">Bluetooth / POS printer format</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close thermal receipt preview"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-black/5 dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 no-print">
          <div className="inline-flex rounded-lg bg-white dark:bg-[#0D111A] p-0.5 border border-[#E5E7EB] dark:border-[#252D42]">
            {(['58mm', '80mm'] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                className={`px-3 py-1 rounded-md text-xs font-bold ${
                  paperWidth === w ? 'bg-[#0E1322] text-[#FBBF24]' : 'text-[#64748B]'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#2553EB] text-white text-xs font-bold hover:bg-[#0E1322]"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Print Receipt</span>
          </button>
        </div>

        {/* Printable narrow receipt */}
        <div className="flex justify-center">
          <div
            className={`bg-white text-[#111827] font-mono text-[11px] leading-snug p-4 rounded-xl border border-[#CBD2DF] shadow-inner ${
              paperWidth === '58mm' ? 'w-[228px]' : 'w-[304px]'
            }`}
          >
            <div className="text-center border-b border-dashed border-[#6B7280] pb-2 space-y-0.5">
              <p className="font-bold text-sm uppercase tracking-wide">{workspace.business.name}</p>
              {workspace.business.city && <p>{workspace.business.city}</p>}
              {workspace.business.phone && <p>Ph: {workspace.business.phone}</p>}
              {workspace.business.gstNumber && <p>GSTIN: {workspace.business.gstNumber}</p>}
            </div>

            <div className="py-2 border-b border-dashed border-[#6B7280] space-y-0.5 text-[10.5px]">
              <div className="flex justify-between">
                <span>Bill: {receiptNumber}</span>
                <span>{formatISTDate(dateIso, { day: '2-digit', month: 'short', year: '2-digit' })}</span>
              </div>
              <div className="flex justify-between">
                <span>Mode: {paymentMethod.toUpperCase()}</span>
                <span>{formatISTTime(dateIso)}</span>
              </div>
              {customerName && <p>Customer: {customerName}</p>}
            </div>

            <div className="py-2 border-b border-dashed border-[#6B7280] space-y-1.5">
              <div className="flex justify-between font-bold text-[10px]">
                <span>ITEM</span>
                <span>QTY × RATE · AMT</span>
              </div>
              {items.map((item, idx) => (
                <div key={idx} className="space-y-0.5">
                  <p className="truncate font-semibold">{item.name}</p>
                  <div className="flex justify-between text-[10.5px]">
                    <span>
                      {item.quantity} × {Math.round(item.unitPricePaise / 100)}
                    </span>
                    <span className="font-bold">{formatINRFromPaise(item.quantity * item.unitPricePaise)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="py-2 border-b border-dashed border-[#6B7280] space-y-0.5">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatINRFromPaise(subtotalPaise)}</span>
              </div>
              {discountPaise > 0 && (
                <div className="flex justify-between">
                  <span>Discount</span>
                  <span>−{formatINRFromPaise(discountPaise)}</span>
                </div>
              )}
              {gstRatePct > 0 && (
                <>
                  <div className="flex justify-between text-[10px]">
                    <span>CGST ({gstRatePct / 2}%)</span>
                    <span>{formatINRFromPaise(Math.round(gstPaise / 2))}</span>
                  </div>
                  <div className="flex justify-between text-[10px]">
                    <span>SGST ({gstRatePct / 2}%)</span>
                    <span>{formatINRFromPaise(gstPaise - Math.round(gstPaise / 2))}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between font-bold text-sm pt-1 border-t border-dotted border-[#9CA3AF]">
                <span>TOTAL</span>
                <span>{formatINRFromPaise(grandTotalPaise)}</span>
              </div>
            </div>

            {hasUpi && (
              <div className="pt-3 flex flex-col items-center gap-1 border-b border-dashed border-[#6B7280] pb-2.5">
                <QRCodeSVG value={upiUrl} size={96} level="M" fgColor="#111827" />
                <p className="text-[9.5px] font-semibold">Scan to pay via UPI</p>
                <p className="text-[9.5px]">{upiId}</p>
              </div>
            )}

            <p className="text-center pt-2 text-[10px]">Thank you! Visit again.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
