import {
  ArrowLeftRight,
  Banknote,
  CarFront,
  Coffee,
  Dumbbell,
  Gift,
  HeartHandshake,
  House,
  Landmark,
  PiggyBank,
  CalendarClock,
  Repeat,
  Shirt,
  ShoppingBasket,
  Wifi,
  type LucideIcon,
} from 'lucide-react';
import type { CategoryId } from '../domain/types';

export const OTHER_COLOR = '#8a867d';

/**
 * A hue for every kind of spending on the black background, in an order chosen so neighbours stay
 * distinct for colour-blind people. Always shown with an icon and a name.
 */
export const CATEGORY_STYLE: Record<CategoryId, { icon: LucideIcon; color: string }> = {
  home: { icon: House, color: '#338ced' },
  eatingOut: { icon: Coffee, color: '#e76624' },
  groceries: { icon: ShoppingBasket, color: '#00a888' },
  transport: { icon: CarFront, color: '#d28e05' },
  family: { icon: HeartHandshake, color: '#e24d8b' },
  health: { icon: Dumbbell, color: '#0aac23' },
  instalments: { icon: CalendarClock, color: '#9887ef' },
  clothing: { icon: Shirt, color: '#eb6263' },
  subscriptions: { icon: Repeat, color: '#1fa3bd' },
  gifts: { icon: Gift, color: '#c0752a' },
  bills: { icon: Wifi, color: '#a855e0' },
  fees: { icon: Landmark, color: '#8aa318' },
  income: { icon: Banknote, color: '#00a888' },
  savings: { icon: PiggyBank, color: '#338ced' },
  transfer: { icon: ArrowLeftRight, color: OTHER_COLOR },
};
