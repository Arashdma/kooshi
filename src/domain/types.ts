/** Amounts are always in rial and signed: negative means money left the account. */
export type Rial = number;
/** Jalali month, `YYYY/MM`. */
export type Month = string;

export type CategoryId =
  | 'groceries'
  | 'eatingOut'
  | 'home'
  | 'instalments'
  | 'family'
  | 'subscriptions'
  | 'transport'
  | 'health'
  | 'clothing'
  | 'gifts'
  | 'bills'
  | 'fees'
  | 'income'
  | 'savings'
  | 'transfer';

/** One row of a bank statement, exactly as the bank printed it. */
export interface Transaction {
  id: string;
  /** Jalali date, `YYYY/MM/DD`. */
  date: string;
  /** `HH:MM`, or empty when the bank does not print it. */
  time: string;
  amount: Rial;
  /** Normalised description. */
  text: string;
  documentNo: string;
  balance: Rial | null;
  bank: string;
}

/** What the user (or a built-in rule) says a payee is. */
export interface Label {
  category: CategoryId;
  name: string;
}
export interface Rule extends Label {
  /** Paid at the end of a month for the next one, e.g. instalments. */
  forNextMonth?: boolean;
  /** Skip the "unusually large amount" question for this payee. */
  anyAmount?: boolean;
}
/** A share of one payment that was for several things. Signed like the payment itself. */
export interface Part extends Label {
  amount: Rial;
}
export interface Override extends Label {
  /** The payment was for more than one thing. The parts add up to it. */
  parts?: Part[];
  month?: Month;
  /** The user said this answer is for one transaction only, so nothing is learned from it. */
  onlyThis?: boolean;
  /** The user insists: it is income although it looks like a move between own accounts, or it is no salary. */
  certain?: boolean;
}
export interface ManualEntry extends Label {
  id: string;
  date: string;
  amount: Rial;
  month?: Month;
}

/** Answers from onboarding that help guess what a transaction was. */
export interface Profile {
  living?: 'family' | 'rent' | 'own' | 'other';
  /** When the salary arrives. At the end of a month it counts for the next one. */
  paidAt?: 'end' | 'start' | 'varies' | 'never';
  instalments?: 'some' | 'none';
  /** Who gets a monthly transfer. */
  sendsTo?: 'family' | 'savings' | 'both' | 'nobody';
  /** Who small deposits usually come from. */
  paidBy?: 'friends' | 'customers' | 'both' | 'employer';
  /** Bought on the way home from work. */
  onTheWay?: 'groceries' | 'eatingOut' | 'both' | 'nothing';
  rentAt?: 'turn' | 'middle';
  /** Another payment that comes every month and is always the same size. */
  otherIncome?: 'fixed' | 'none';
  /** Whether the user writes down what cash was spent on. */
  cash?: 'written' | 'spent';
  /** On working days. */
  lunch?: 'out' | 'brought';
}

export interface AppState {
  version: 3;
  transactions: Transaction[];
  /** Learned payees, by payee key. */
  rules: Record<string, Rule>;
  /** Corrections to single transactions, by transaction id. */
  overrides: Record<string, Override>;
  manual: ManualEntry[];
  /** The user's own account numbers, so moving money between them is not spending. */
  ownAccounts: string[];
  /** Cards of the user whose statements are not here. */
  ownCards: string[];
  ownerName: string;
  /** Custom category names. */
  categoryNames: Partial<Record<CategoryId, string>>;
  profile: Profile;
  onboarded: boolean;
  /** Buttons make no sound. */
  muted: boolean;
  /** For the reminder: the last backup, and when to ask again. Days are Gregorian, `YYYY-MM-DD`. */
  backup: { at?: string; count: number; remindFrom?: string };
  demo: boolean;
}

export interface Suggestion {
  category?: CategoryId;
  name?: string;
  reason: string;
}
export interface Payee {
  /** Stable identity: terminal, gateway, card, account or a well-known tag. Empty when unknown. */
  key: string;
  /** Persian description of the payment type. */
  kind: string;
  /** Terminal, card or account number to show. */
  code?: string;
  /** Person's name, when the bank prints it. */
  person?: string;
}
interface Resolved extends Transaction {
  /** This is a share of a payment that was split. */
  partOf?: { id: string; total: Rial };
  payee: Payee;
  month: Month;
  manual: boolean;
  /** From an account of the user whose statement is not here. It may be a salary. */
  brought?: boolean;
}
export interface KnownEntry extends Resolved {
  known: true;
  category: CategoryId;
  name: string;
}
export interface UnknownEntry extends Resolved {
  known: false;
  /** Same payee as a known one, but far more expensive than usual. */
  unusual: boolean;
  suggestion?: Suggestion;
}
export type Entry = KnownEntry | UnknownEntry;
