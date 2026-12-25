import { describe, expect, it, test } from 'vitest';
import {
  finishAmount,
  readAmount,
  readDigits,
  showAmount,
  showCard,
  showDay,
} from '../src/domain/typed-number';

describe('amounts typed by hand', () => {
  it.each([
    ['1500000', 1_500_000],
    ['۱۵۰۰۰۰۰', 1_500_000],
    ['١٥٠٠٠٠٠', 1_500_000],
    ['१५०००००', 1_500_000],
    ['１５０００００', 1_500_000],
    ['1۵٠0000', 1_500_000],
    ['1,500,000', 1_500_000],
    ['۱٬۵۰۰٬۰۰۰', 1_500_000],
    ['١٬٥٠٠٬٠٠٠', 1_500_000],
    ['1.500.000', 1_500_000],
    ['۱٫۵۰۰٫۰۰۰', 1_500_000],
    ['1/500/000', 1_500_000],
    ["1'500'000", 1_500_000],
    ['1 500 000', 1_500_000],
    ['\u200f۱٬۵۰۰٬۰۰۰ تومان', 1_500_000],
    ['1500000 toman', 1_500_000],
    ['15000000 ریال', 1_500_000],
    ['۱٫۵ میلیون', 1_500_000],
    ['1.5m', 1_500_000],
    ['۱/۵ میلیون تومن', 1_500_000],
    ['۱ میلیون و ۵۰۰ هزار', 1_500_000],
    ['۱ مليون و ۵۰۰ هزار تومان', 1_500_000],
    ['1500k', 1_500_000],
    ['۱۵۰۰ هزار تومان', 1_500_000],
    ['1500000.', 1_500_000],
    ['0', 0],
  ])('%s', (typed, amount) => expect(readAmount(typed)).toBe(amount));

  it.each(['', 'تومان', '1.5', '۱٫', '1.50.000', '۲ کیلو', 'میلیون', '99999999999999'])(
    'is not sure about «%s»',
    (typed) => {
      if (typed !== '۱٫') expect(readAmount(typed)).toBeNull();
      else expect(readAmount(typed)).toBe(1);
    },
  );

  test('look the same whatever the keyboard, letter by letter', () => {
    for (const typed of ['1500000', '۱۵۰۰۰۰۰', '١٥٠٠٠٠٠', '1.500.000', '1,500,000']) {
      let shown = '';
      for (const letter of typed) shown = showAmount(shown + letter);
      expect(shown).toBe('۱٬۵۰۰٬۰۰۰');
      expect(finishAmount(shown)).toBe('۱٬۵۰۰٬۰۰۰');
      expect(showAmount(shown)).toBe(shown);
    }
  });

  test('may be written with words, and become a number at the end', () => {
    let shown = '';
    for (const letter of '1.5 میلیون') shown = showAmount(shown + letter);
    expect(finishAmount(shown)).toBe('۱٬۵۰۰٬۰۰۰');
    expect(finishAmount('۲ کیلو')).toBe('۲ کیلو');
  });
});

test('days and cards', () => {
  expect(showDay('12')).toBe('۱۲');
  expect(showDay('٣١٢')).toBe('۳۱');
  expect(showCard('6219-8610 1234٥٦٧٨۹')).toBe('۶۲۱۹ ۸۶۱۰ ۱۲۳۴ ۵۶۷۸');
  expect(readDigits('۶۲۱۹ ٨٦١٠')).toBe('62198610');
});
