/** What the two home pages share: the section heading and the white card. */

export function Heading({ eyebrow, title, accent, subtitle }: Record<string, string | undefined>) {
  return (
    <div className="mx-auto mb-10 max-w-3xl text-center lg:mb-14">
      <p className="inline-block rounded-full bg-[#e6f2ef] px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-[#2a6359] dark:bg-gray-800 dark:text-teal-300">
        {eyebrow}
      </p>
      <h2 className="mt-4 text-balance text-3xl font-extrabold tracking-tight text-[#1f1a4d] dark:text-white sm:text-4xl lg:text-5xl">
        {title}{' '}
        {accent && (
          <span className="bg-gradient-to-r from-[#2f7d6d] to-[#5b46c8] bg-clip-text text-transparent">
            {accent}
          </span>
        )}
      </h2>
      {subtitle && (
        <p className="mt-4 text-balance text-lg text-gray-600 dark:text-gray-300">{subtitle}</p>
      )}
    </div>
  )
}

export const CARD =
  'rounded-3xl border border-gray-100 bg-white p-6 shadow-lg shadow-[#3b2f8f]/5 dark:border-gray-700 dark:bg-gray-800'
