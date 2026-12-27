import type { Profile } from '../../domain/types';

export interface Answer {
  text: string;
  /** What Kooshi says after eating the answer. */
  reply: string;
  profile: Profile;
  /** Two of these share a line, so four answers take no more room than three. */
  isShort?: true;
}
interface Question {
  text: string;
  answers: Answer[];
  onlyIf?: (profile: Profile) => boolean;
}

/** Every question here changes how transactions are guessed. If it does not, it is not asked. */
export const QUESTIONS: Question[] = [
  {
    text: 'شب کجا می‌خوابی؟',
    answers: [
      { text: 'خونه‌ی مامان‌اینا', reply: 'غذای مامان، مفتی!', profile: { living: 'family' } },
      { text: 'مستأجرم', reply: 'دهن صاحب‌خونه سرویس!', profile: { living: 'rent' } },
      { text: 'خونه‌ی خودم', reply: 'منم راه می‌دی؟', profile: { living: 'own' }, isShort: true },
      { text: 'هیچ‌کدوم', reply: 'مرموز! خوشم اومد.', profile: { living: 'other' }, isShort: true },
    ],
  },
  {
    text: 'حقوقت کی میاد؟',
    answers: [
      { text: 'آخر ماه', reply: 'پس مال ماه بعده.', profile: { paidAt: 'end' } },
      { text: 'اول ماه', reply: 'چه زودم می‌ره!', profile: { paidAt: 'start' } },
      {
        text: 'معلوم نیست!',
        reply: 'هیجان دوست داری.',
        profile: { paidAt: 'varies' },
        isShort: true,
      },
      {
        text: 'حقوق ندارم',
        reply: 'پس بریم سراغ خرجا.',
        profile: { paidAt: 'never' },
        isShort: true,
      },
    ],
  },
  {
    text: 'قسط هم داری؟',
    answers: [
      { text: 'یکی دو تا', reply: 'همه دارن، غصه نخور.', profile: { instalments: 'some' } },
      { text: 'نپرس، زیاد', reply: 'باشه باشه، نپرسیدم!', profile: { instalments: 'some' } },
      { text: 'ندارم', reply: 'خوش به حالت!', profile: { instalments: 'none' } },
    ],
  },
  {
    text: 'هر ماه به کی پول می‌زنی؟',
    answers: [
      { text: 'خانواده', reply: 'چه آدم حسابی‌ای!', profile: { sendsTo: 'family' } },
      { text: 'پس‌انداز خودم', reply: 'چه اراده‌ای!', profile: { sendsTo: 'savings' } },
      { text: 'هر دو', reply: 'برای من چی می‌مونه؟', profile: { sendsTo: 'both' }, isShort: true },
      { text: 'هیچ‌کدوم', reply: 'حتی به من؟', profile: { sendsTo: 'nobody' }, isShort: true },
    ],
  },
  {
    text: 'کی به تو پول می‌زنه؟',
    answers: [
      { text: 'رفیقام، دُنگشون رو', reply: 'بالاخره دادن؟', profile: { paidBy: 'friends' } },
      { text: 'مشتری‌هام', reply: 'رئیس خودتی پس!', profile: { paidBy: 'customers' } },
      { text: 'هر دو', reply: 'چه پرطرفدار!', profile: { paidBy: 'both' }, isShort: true },
      {
        text: 'هیچ‌کدوم',
        reply: 'خودم هواتو دارم.',
        profile: { paidBy: 'employer' },
        isShort: true,
      },
    ],
  },
  {
    text: 'سر راه خونه چی می‌خری؟',
    answers: [
      { text: 'نون و ماست و اینا', reply: 'ماستش پرچرب باشه.', profile: { onTheWay: 'groceries' } },
      { text: 'یه چیزی می‌خورم', reply: 'تنها تنها؟', profile: { onTheWay: 'eatingOut' } },
      { text: 'هر دو', reply: 'نوش جونت!', profile: { onTheWay: 'both' }, isShort: true },
      {
        text: 'هیچ‌کدوم',
        reply: 'منم گشنه موندم.',
        profile: { onTheWay: 'nothing' },
        isShort: true,
      },
    ],
  },
];

/** Asked in Settings only, so the start stays short. The same rule holds: each one changes a guess. */
export const MORE_QUESTIONS: Question[] = [
  {
    text: 'اجاره رو کِی می‌دی؟',
    onlyIf: ({ living }) => living === 'rent',
    answers: [
      { text: 'سر ماه', reply: '', profile: { rentAt: 'turn' } },
      { text: 'وسط ماه', reply: '', profile: { rentAt: 'middle' } },
    ],
  },
  {
    text: 'جز حقوقت، پول ثابت دیگه‌ای هم هر ماه میاد؟',
    answers: [
      { text: 'آره، همیشه همون‌قدر', reply: '', profile: { otherIncome: 'fixed' } },
      { text: 'نه', reply: '', profile: { otherIncome: 'none' } },
    ],
  },
  {
    text: 'پول نقد که می‌گیری چی می‌شه؟',
    answers: [
      { text: 'خرج‌هاش رو خودم می‌نویسم', reply: '', profile: { cash: 'written' } },
      { text: 'خرج شده حسابش کن', reply: '', profile: { cash: 'spent' } },
    ],
  },
  {
    text: 'ناهارِ سر کار؟',
    answers: [
      { text: 'می‌خرم', reply: '', profile: { lunch: 'out' } },
      { text: 'از خونه می‌برم', reply: '', profile: { lunch: 'brought' } },
    ],
  },
];

/** Later answers win. */
export const profileFor = (answers: Answer[]): Profile =>
  Object.assign({}, ...answers.map((a) => a.profile));
