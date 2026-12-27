import { Onest } from 'next/font/google'

/** The designer's typeface; cyrillic-ext carries the Kyrgyz letters. */
export const onest = Onest({
  subsets: ['latin', 'cyrillic', 'cyrillic-ext'],
  display: 'swap',
})
