import { useTranslations } from 'next-intl'

// ─── Main component ───────────────────────────────────────────────────────────

// Localise a category string stored in English in Firestore.
// Falls back to the original value so new categories appear immediately
// without requiring a translation deployment.
export function useCategoryLabel() {
  const t = useTranslations('marketplace')
  const categoryLabels = t.raw('categoryLabels') as Record<string, string>

  return (cat: string) => {
    return categoryLabels[cat] ?? cat
  }
}
