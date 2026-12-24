import type { AppState, CategoryId } from './types';

/** Categories money is spent on, in the order they are offered. */
export const SPENDING: CategoryId[] = [
  'groceries',
  'eatingOut',
  'home',
  'instalments',
  'family',
  'subscriptions',
  'transport',
  'health',
  'clothing',
  'gifts',
  'bills',
  'fees',
];
/** Money that moved without being spent. */
export const MOVEMENTS: CategoryId[] = ['income', 'savings', 'transfer'];
export const ALL_CATEGORIES = [...SPENDING, ...MOVEMENTS];

const NAMES: Record<CategoryId, string> = {
  groceries: 'سوپرمارکت و روزمره',
  eatingOut: 'رستوران و کافه',
  home: 'خانه و اجاره',
  instalments: 'اقساط',
  family: 'خانواده',
  subscriptions: 'اشتراک‌ها',
  transport: 'حمل‌ونقل',
  health: 'ورزش و سلامت',
  clothing: 'پوشاک',
  gifts: 'هدیه',
  bills: 'اینترنت و قبض',
  fees: 'کارمزد بانک',
  income: 'درآمد',
  savings: 'پس‌انداز',
  transfer: 'بین حساب‌ها',
};

export function categoryName(
  id: CategoryId,
  state: Pick<AppState, 'categoryNames' | 'profile'>,
): string {
  const isRentFree = state.profile.living === 'own' || state.profile.living === 'family';
  return state.categoryNames[id] ?? (id === 'home' && isRentFree ? 'خانه' : NAMES[id]);
}

export const isCategory = (value: unknown): value is CategoryId =>
  ALL_CATEGORIES.includes(value as CategoryId);
