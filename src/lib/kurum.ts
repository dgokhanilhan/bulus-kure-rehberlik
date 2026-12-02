import { kurumBul } from './kurumMarka'

/** Bu derlemenin kurumu (VITE_SCHOOL_SLUG; boşsa Buluş Küre Koleji). Veritabanındaki okul adı yüklenene kadar da bu ad görünür. */
export const KURUM = kurumBul(import.meta.env.VITE_SCHOOL_SLUG)
