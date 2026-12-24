import type { Persona, Profile } from '../../domain/types';

export const BACKGROUNDS = {
  sky: 'linear-gradient(#e6f5ff, #bfe3fb)',
  mint: 'linear-gradient(#dff9f0, #aee8d5)',
  lavender: 'linear-gradient(#efecff, #cfc7ff)',
  pink: 'linear-gradient(#ffeaf1, #ffc6d9)',
  aqua: 'linear-gradient(#dcf7fb, #a6e3ee)',
  lilac: 'linear-gradient(#fbeaff, #e8c3f6)',
  lime: 'linear-gradient(#f3fadb, #d2ec9a)',
  coral: 'linear-gradient(#ffe8e6, #ffc0bd)',
  rose: 'linear-gradient(#ffe6f3, #ffbade)',
};
export type Background = keyof typeof BACKGROUNDS;

export interface Answer {
  text: string;
  /** What Kooshi says after eating the answer. */
  reply: string;
  /** Counts towards the result. */
  persona?: Persona;
  /** Helps the app guess purchases later. */
  profile?: Profile;
}
interface Question {
  text: string;
  background: Background;
  answers: Answer[];
  /** Only asked when this holds for the answers so far. */
  when?: (profile: Profile) => boolean;
}

const commutes = (profile: Profile) => profile.day === 'commute';

export const QUESTIONS: Question[] = [
  {
    text: 'حقوقت میاد، حرکت اولت چیه؟',
    background: 'mint',
    answers: [
      { text: 'قبض و قسط، خلاص', reply: 'چه آدم حسابی‌ای!', persona: 'saver' },
      { text: 'شام مهمون من!', reply: 'منم هستم؟', persona: 'host' },
      { text: 'کی اومد؟ کی رفت؟', reply: 'والا منم ندیدمش!', persona: 'blindfold' },
    ],
  },
  {
    text: 'شب کجا می‌خوابی؟',
    background: 'lilac',
    answers: [
      { text: 'خونه‌ی مامان‌اینا', reply: 'غذای مامان، مفتی!', profile: { living: 'family' } },
      { text: 'مستأجرم', reply: 'دهن صاحب‌خونه سرویس!', profile: { living: 'rent' } },
      { text: 'خونه‌ی خودم', reply: 'منم راه می‌دی؟', profile: { living: 'own' } },
    ],
  },
  {
    text: 'یه چیزی نصف قیمت شده!',
    background: 'lavender',
    answers: [
      { text: 'لازم ندارم، رد شو', reply: 'چه اراده‌ای!', persona: 'saver' },
      { text: 'دو تا بده!', reply: 'حالا چی هست؟', persona: 'shopper' },
      { text: 'واسه رفیقم می‌گیرم', reply: 'رفیقت منم دیگه؟', persona: 'host' },
    ],
  },
  {
    text: 'روزات چه شکلیه؟',
    background: 'aqua',
    answers: [
      { text: 'صبح می‌رم، عصر میام', reply: 'کله‌ی سحر؟!', profile: { day: 'commute' } },
      { text: 'از خونه کار می‌کنم', reply: 'با پیژامه؟', profile: { day: 'remote' } },
      { text: 'هر روز یه جورم', reply: 'هیجان دوست داری.', profile: { day: 'shifts' } },
    ],
  },
  {
    text: 'کی می‌رسی خونه؟',
    background: 'sky',
    when: commutes,
    answers: [
      { text: 'پنج اینا', reply: 'هنوز آفتابه!', profile: { homeAt: 17 } },
      { text: 'هفت اینا', reply: 'ترافیک، نه؟', profile: { homeAt: 19 } },
      { text: 'نُه به بعد', reply: 'خسته نباشی.', profile: { homeAt: 21 } },
    ],
  },
  {
    text: 'سر راه چی می‌خری؟',
    background: 'lime',
    when: commutes,
    answers: [
      { text: 'نون و ماست و اینا', reply: 'ماستش پرچرب باشه.', profile: { onTheWay: 'groceries' } },
      { text: 'یه چیزی می‌خورم', reply: 'تنها تنها؟', profile: { onTheWay: 'eatingOut' } },
      { text: 'هیچی، مستقیم خونه', reply: 'منم گشنه موندم.', profile: { onTheWay: 'nothing' } },
    ],
  },
  {
    text: 'الان چقدر تو حسابته؟',
    background: 'pink',
    answers: [
      { text: 'تا ریالش رو می‌دونم', reply: 'ترسناکی!', persona: 'saver' },
      { text: 'یه حدودی می‌دونم', reply: 'حدودِ چند تا کفش؟', persona: 'shopper' },
      { text: 'نپرس، خوشم نمیاد', reply: 'باشه باشه، نپرسیدم!', persona: 'blindfold' },
    ],
  },
  {
    text: 'بیستمِ ماه وضعت چطوره؟',
    background: 'mint',
    answers: [
      { text: 'هنوز پول دارم', reply: 'یه قرضی می‌دی؟', persona: 'saver' },
      { text: 'خوش‌تیپم ولی پول ندارم', reply: 'ارزشش رو داشت.', persona: 'shopper' },
      { text: 'با نون و پنیر سر می‌کنم', reply: 'گردو هم داری؟', persona: 'blindfold' },
    ],
  },
];

export const PERSONAS: Record<
  Persona,
  { title: string; description: string; background: Background }
> = {
  saver: {
    title: 'تو یه گاوصندوقی!',
    description: 'پول میاد تو، بیرون نمیاد.',
    background: 'lime',
  },
  host: { title: 'تو یه دست‌ودلبازی!', description: 'دُنگ؟ اون دیگه چیه؟', background: 'coral' },
  shopper: {
    title: 'تو یه سبدپُرکنی!',
    description: 'تخفیف داشت، خریدم!',
    background: 'rose',
  },
  blindfold: {
    title: 'تو یه چشم‌بسته‌ای!',
    description: 'نبینم، پس خرج نشده.',
    background: 'lavender',
  },
};

/** How many questions offer each persona, so rarer ones are not at a disadvantage. */
const chances = (persona: Persona) =>
  QUESTIONS.filter((q) => q.answers.some((a) => a.persona === persona)).length;

/** The persona chosen most often for its chances; the latest answer breaks ties. */
export function personaFor(answers: Answer[]): Persona | undefined {
  const picked = answers.map((a) => a.persona).filter((p) => p !== undefined);
  const score = (persona: Persona) =>
    picked.filter((p) => p === persona).length / chances(persona) +
    picked.lastIndexOf(persona) / 100;
  return [...new Set(picked)].sort((a, b) => score(b) - score(a))[0];
}

/** Later answers win. Answers that no longer apply, such as when the user gets home, are left out. */
export const profileFor = (answers: Answer[]): Profile =>
  Object.assign({}, ...answers.map((a) => a.profile));

export const questionsFor = (profile: Profile) =>
  QUESTIONS.filter((q) => !q.when || q.when(profile));
