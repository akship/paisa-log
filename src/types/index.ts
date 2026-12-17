import { Timestamp } from 'firebase/firestore';

// ─── Auth & Users ───────────────────────────────────────────────────────────

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string | null;
  isAnonymous: boolean;
  createdAt: Timestamp;
}

// ─── Groups ──────────────────────────────────────────────────────────────────

export interface Group {
  id: string; // Firestore document ID (used as URL slug)
  name: string;
  ownerId: string;
  ownerName: string;
  memberLimit: number;
  currency: string;       // e.g. "INR"
  currencySymbol: string; // e.g. "₹"
  approvedEditors: string[]; // Array of UIDs
  dummyMembers: { id: string; name: string }[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ─── Transactions ────────────────────────────────────────────────────────────

export type SplitType = 'equal' | 'percentage' | 'custom' | 'settlement';
export type TransactionStatus = 'active' | 'soft_deleted';

export interface MemberSplit {
  share: number;       // resolved absolute amount this person owes
  displayName: string; // snapshot at write-time
}

export interface Transaction {
  id: string;
  description: string;
  amount: number;
  paidBy: string;           // UID
  paidByName: string;       // snapshot
  splitType: SplitType;
  splitAmong: Record<string, MemberSplit>;
  status: TransactionStatus;
  deletedBy: string | null;
  deletedByName: string | null;
  editHistory?: { action: 'edited' | 'deleted' | 'restored' | 'deleted_for_edit', by: string, byName: string, at: Timestamp, previousAmount?: number, previousSplitType?: string }[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

// ─── Access Requests ─────────────────────────────────────────────────────────

export type RequestStatus = 'pending' | 'approved' | 'rejected';

export interface AccessRequest {
  uid: string;
  displayName: string;
  isAnonymous: boolean;
  photoURL: string | null;
  status: RequestStatus;
  requestedAt: Timestamp;
}

// ─── Ledger ──────────────────────────────────────────────────────────────────

export interface BalanceEntry {
  uid: string;
  displayName: string;
  netBalance: number; // positive = owed money, negative = owes money
}

export interface Settlement {
  fromUid: string;
  fromName: string;
  toUid: string;
  toName: string;
  amount: number;
}

// ─── UI State ────────────────────────────────────────────────────────────────

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  message: string;
  type: ToastType;
}

export interface CurrencyOption {
  code: string;
  symbol: string;
  label: string;
}

export const CURRENCY_OPTIONS: CurrencyOption[] = [
  { code: 'INR', symbol: '₹', label: 'Indian Rupee (₹)' },
  { code: 'USD', symbol: '$', label: 'US Dollar ($)' },
  { code: 'EUR', symbol: '€', label: 'Euro (€)' },
  { code: 'GBP', symbol: '£', label: 'British Pound (£)' },
  { code: 'JPY', symbol: '¥', label: 'Japanese Yen (¥)' },
  { code: 'AED', symbol: 'د.إ', label: 'UAE Dirham (د.إ)' },
  { code: 'SGD', symbol: 'S$', label: 'Singapore Dollar (S$)' },
  { code: 'CAD', symbol: 'CA$', label: 'Canadian Dollar (CA$)' },
  { code: 'AUD', symbol: 'A$', label: 'Australian Dollar (A$)' },
];
