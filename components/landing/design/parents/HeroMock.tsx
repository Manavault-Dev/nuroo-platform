import { useTranslations } from 'next-intl'
import { GREEN, INK, MUTED, PhoneGradients, WHITE } from '../phoneParts'
import { MatchScreen } from '../screens'

const ROWS = [
  { n: 1, y: 232, fill: INK, ink: WHITE },
  { n: 2, y: 302, fill: '#d6e3de', ink: GREEN },
  { n: 3, y: 373, fill: '#aab592', ink: INK },
] as const

/** A phone with the picked specialists and the catalogue card over it. Invented data. */
export function ParentsHeroMock() {
  const t = useTranslations('landing.design.family.mock')

  return (
    <svg viewBox="0 0 640 580" className="h-auto w-full" role="img" aria-label={t('alt')}>
      <defs>
        <PhoneGradients ids="mum-hero" />
      </defs>
      <g transform="translate(40 45) rotate(-7) scale(0.87)">
        <MatchScreen ids="mum-hero" />
      </g>

      <g transform="translate(60 12)">
        <rect x="159" y="84" width="413" height="397" rx="22" fill="#000" opacity="0.25" />
        <rect x="156" y="74" width="413" height="397" rx="22" fill="#f4f3ef" />
        <rect x="173" y="91" width="378" height="45" rx="13" fill="#e2e2dd" />
        <circle cx="194" cy="113" r="5" fill="none" stroke={INK} strokeWidth="1.6" />
        <path d="M198 117l4 4" stroke={INK} strokeWidth="1.6" />
        <text x="210" y="117" fontSize="12.5" fill={MUTED}>
          {t('search')}
        </text>
        <rect x="461" y="96" width="85" height="35" rx="10" fill={WHITE} />
        <text x="503.5" y="118" fontSize="12" fontWeight="600" textAnchor="middle" fill={INK}>
          {t('near')}
        </text>

        {(['tab1', 'tab2', 'tab3'] as const).map((key, i) => {
          const x = [173, 258, 380][i]
          const width = [78, 114, 104][i]
          return (
            <g key={key}>
              <rect
                x={x}
                y="151"
                width={width}
                height="31"
                rx="15.5"
                fill={i ? 'none' : INK}
                stroke={i ? '#cfcfc8' : INK}
              />
              <text
                x={x + width / 2}
                y="171"
                fontSize="12"
                fontWeight="600"
                textAnchor="middle"
                fill={i ? INK : WHITE}
              >
                {t(key)}
              </text>
            </g>
          )
        })}

        {ROWS.map(({ n, y, fill, ink }) => (
          <g key={n}>
            <circle cx="208" cy={y} r="23" fill={fill} />
            <text x="208" y={y + 5} fontSize="14" fontWeight="700" textAnchor="middle" fill={ink}>
              {t(`name${n}`).slice(0, 1)}
            </text>
            <text x="244" y={y - 6} fontSize="15" fontWeight="700" fill={INK}>
              {t(`name${n}`)}
            </text>
            <text x="244" y={y + 17} fontSize="11" fill={MUTED}>
              {t(`meta${n}`)}
            </text>
            <text x="539" y={y + 5} fontSize="14" fontWeight="700" textAnchor="end" fill={INK}>
              {t(n === 1 ? 'rating' : 'new')}
            </text>
          </g>
        ))}

        <line x1="173" y1="423" x2="551" y2="423" stroke="#d9d9d3" />
        <text x="173" y="449" fontSize="12" fill={MUTED}>
          {t('footer')}
        </text>
        <text x="551" y="449" fontSize="12" fontWeight="600" textAnchor="end" fill={GREEN}>
          {t('all')}
        </text>
      </g>

      {/* the mascot and its hint */}
      <g className="nm-bob">
        <image href="/mascot-3.svg" x="5" y="425" width="125" height="125" />
        <rect x="150" y="500" width="460" height="44" rx="13" fill="#2a322e" stroke="#4b554f" />
        <text x="170" y="527" fontSize="12" fill={WHITE}>
          {t('ask')}
          <tspan dx="10" fontWeight="600" fill="#9fd0bf">
            {t('start')}
          </tspan>
        </text>
      </g>
    </svg>
  )
}
