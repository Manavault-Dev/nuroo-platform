import { apiClient } from '@/lib/b2b/api'

/**
 * Show a receipt in a new tab. The file is private and needs the login token, so it cannot be
 * a plain link: it is fetched, then shown from a temporary address in the browser.
 *
 * The tab is opened first, while the click is still fresh — a tab opened after the download
 * is the kind browsers block as a pop-up.
 */
export async function openExpenseReceipt(orgId: string, expenseId: string): Promise<void> {
  const tab = window.open('', '_blank')
  try {
    const { blob } = await apiClient.downloadExpenseReceipt(orgId, expenseId)
    const url = URL.createObjectURL(blob)
    if (tab) tab.location.href = url
    else window.open(url, '_blank')
    // long enough for the tab to read it, short enough not to keep the file in memory
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (err) {
    tab?.close()
    throw err
  }
}
