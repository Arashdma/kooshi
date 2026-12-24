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

const GREY = '#84918f';
export const OTHER_COLOR = GREY;

/**
 * Eight hues in an order chosen so neighbours stay distinct for colour-blind people. The remaining
 * categories are usually small, so they share grey and are always shown with their icon and name.
 */
export const CATEGORY_STYLE: Record<CategoryId, { icon: LucideIcon; color: string }> = {
  home: { icon: House, color: '#257de0' },
  eatingOut: { icon: Coffee, color: '#f47230' },
  groceries: { icon: ShoppingBasket, color: '#00a886' },
  transport: { icon: CarFront, color: '#eda100' },
  family: { icon: HeartHandshake, color: '#ee7fac' },
  health: { icon: Dumbbell, color: '#1c9130' },
  instalments: { icon: CalendarClock, color: '#7c62e8' },
  clothing: { icon: Shirt, color: '#ec4647' },
  subscriptions: { icon: Repeat, color: GREY },
  gifts: { icon: Gift, color: GREY },
  bills: { icon: Wifi, color: GREY },
  fees: { icon: Landmark, color: GREY },
  income: { icon: Banknote, color: '#00a886' },
  savings: { icon: PiggyBank, color: '#257de0' },
  transfer: { icon: ArrowLeftRight, color: GREY },
};
export const hasOwnColor = (id: CategoryId) => CATEGORY_STYLE[id].color !== GREY;
