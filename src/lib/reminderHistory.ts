export type ReminderChannel = 'WhatsApp' | 'SMS' | 'Copied' | 'QR';

export interface ReminderHistoryEntry {
  id: string;
  businessId: string;
  partyId: string;
  partyName: string;
  kind: 'customers' | 'suppliers';
  channel: ReminderChannel;
  amountPaise: number;
  sentAt: string;
}

const STORAGE_PREFIX = 'vv_reminder_history_v1_';
const MAX_ENTRIES = 200;

export function loadReminderHistory(businessId: string): ReminderHistoryEntry[] {
  if (typeof window === 'undefined' || !businessId) return [];
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${businessId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function logReminderSent(
  businessId: string,
  entry: Omit<ReminderHistoryEntry, 'id' | 'businessId' | 'sentAt'>
): ReminderHistoryEntry[] {
  const existing = loadReminderHistory(businessId);
  const nextItem: ReminderHistoryEntry = {
    ...entry,
    id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    businessId,
    sentAt: new Date().toISOString(),
  };
  const updated = [nextItem, ...existing].slice(0, MAX_ENTRIES);
  if (typeof window !== 'undefined' && businessId) {
    try {
      window.localStorage.setItem(`${STORAGE_PREFIX}${businessId}`, JSON.stringify(updated));
    } catch {
      // Ignore storage quota errors safely
    }
  }
  return updated;
}

export function clearReminderHistory(businessId: string): void {
  if (typeof window === 'undefined' || !businessId) return;
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${businessId}`);
  } catch {
    // Ignore
  }
}

export function getLatestReminderMap(entries: ReminderHistoryEntry[]): Record<string, ReminderHistoryEntry> {
  const map: Record<string, ReminderHistoryEntry> = {};
  for (const e of entries) {
    if (!map[e.partyId]) map[e.partyId] = e;
  }
  return map;
}

export function formatReminderTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 0) return 'just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
