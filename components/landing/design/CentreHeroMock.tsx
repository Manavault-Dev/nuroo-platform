import { useTranslations } from 'next-intl'

const INK = '#0f1614'
const MUTED = '#7c8581'
const GREEN = '#2f6457'
const PALE = '#dce7e3'
const LINE = '#e6e6e1'

/** Lessons in the week grid: column, row, label key, time or note key, look. */
const LESSONS = [
  [0, 0, 'speech', '10:00', 'green'],
  [1, 0, 'psychologist', '11:00', 'pale'],
  [2, 0, 'clay', 'group', 'ink'],
  [3, 0, 'speech', 'online', 'outline'],
  [3, 1, 'psychologist', '12:00', 'pale'],
  [4, 1, 'teacher', '11:00', 'green'],
  [4, 2, 'speech', '15:00', 'green'],
  [3, 3, 'speech', '14:00', 'green'],
  [4, 3, 'clay', 'group', 'ink'],
] as const

const LOOKS = {
  green: { fill: GREEN, text: '#fff', stroke: 'none' },
  pale: { fill: PALE, text: INK, stroke: 'none' },
  ink: { fill: INK, text: '#fff', stroke: 'none' },
  outline: { fill: '#f2f6f4', text: INK, stroke: GREEN },
} as const

const STATS = [
  ['24', 'clients'],
  ['6', 'bookings'],
  ['4', 'specialists'],
  ['2', 'activeGroups'],
] as const

const GROUPS = [
  ['groupSpeech', 6, 8],
  ['groupArt', 9, 10],
  ['groupPsych', 4, 6],
] as const

/** The designer's picture of the cabinet. An illustration: every number in it is invented. */
export function CentreHeroMock() {
  const t = useTranslations('landing.design.mock')
  const days = t('days').split(' ')

  return (
    <svg viewBox="0 0 526 376" className="h-auto w-full" role="img" aria-label={t('alt')}>
      <rect x="31" y="20" width="473" height="356" rx="18" fill="#f4f3ef" />
      <image href="/Logo.svg" x="50" y="38" width="21" height="21" />
      <text x="79" y="53" fontSize="11.5" fontWeight="600" fill={INK}>
        {t('centre')}
      </text>
      <text x="485" y="53" fontSize="10" fill={MUTED} textAnchor="end">
        {t('today')}
      </text>

      {STATS.map(([value, key], i) => {
        const x = 47 + i * 112
        const [first, second] = t(key).split('|')
        return (
          <g key={key}>
            <rect x={x} y="71" width="105" height="78" rx="11" fill="#fff" />
            <text x={x + 12} y="103" fontSize="21" fontWeight="700" fill={INK}>
              {value}
            </text>
            <text x={x + 12} y="123" fontSize="9.5" fill={MUTED}>
              {first}
              {second && (
                <tspan x={x + 12} dy="12">
                  {second}
                </tspan>
              )}
            </text>
          </g>
        )
      })}

      <rect x="47" y="157" width="293" height="202" rx="11" fill="#fff" />
      <line x1="61" y1="187" x2="326" y2="187" stroke={LINE} />
      {days.map((day, i) => (
        <text key={day} x={86 + i * 53.5} y="179" fontSize="9.5" fill={MUTED} textAnchor="middle">
          {day}
        </text>
      ))}
      {LESSONS.map(([column, row, name, time, look]) => {
        const x = 61 + column * 53.5
        const y = 190 + row * 39.5
        const { fill, text, stroke } = LOOKS[look]
        return (
          <g key={`${column}-${row}`}>
            <rect x={x} y={y} width="50" height="34" rx="6" fill={fill} stroke={stroke} />
            <text x={x + 5} y={y + 13} fontSize="8" fontWeight="600" fill={text}>
              {t(name)}
            </text>
            <text x={x + 5} y={y + 27} fontSize="7.5" fill={text} opacity="0.7">
              {time === 'group' || time === 'online' ? t(time) : time}
            </text>
          </g>
        )
      })}

      <rect x="348" y="157" width="139" height="202" rx="11" fill="#fff" />
      <text x="360" y="181" fontSize="10.5" fontWeight="600" fill={INK}>
        {t('groups')}
      </text>
      {GROUPS.map(([key, taken, seats], i) => {
        const y = 210 + i * 43
        return (
          <g key={key}>
            <text x="360" y={y} fontSize="10" fontWeight="600" fill={INK}>
              {t(key)}
            </text>
            <text x="475" y={y} fontSize="10" fill={INK} textAnchor="end">
              {taken}/{seats}
            </text>
            <rect x="360" y={y + 10} width="115" height="4" rx="2" fill={LINE} />
            <rect x="360" y={y + 10} width={(115 * taken) / seats} height="4" rx="2" fill={GREEN} />
          </g>
        )
      })}

      <g>
        <rect x="274" y="0" width="251" height="36" rx="18" fill="#fff" />
        <circle cx="292" cy="18" r="10.5" fill={GREEN} />
        <path d="M287.5 18l3 3 6-6" fill="none" stroke="#fff" strokeWidth="1.8" />
        <text x="310" y="21.5" fontSize="9.5" fontWeight="600" fill={INK}>
          {t('reminders')}
          <tspan fill={MUTED} fontWeight="400">
            {' '}
            · {t('remindersCount')}
          </tspan>
        </text>
      </g>

      <g>
        <rect
          x="0"
          y="250"
          width="214"
          height="111"
          rx="13"
          fill="#000"
          opacity="0.18"
          transform="translate(3 6)"
        />
        <rect x="0" y="250" width="214" height="111" rx="13" fill="#fff" />
        <text x="15" y="274" fontSize="9.5" fill={MUTED}>
          {t('newBooking')}
        </text>
        <text x="15" y="293" fontSize="12.5" fontWeight="700" fill={INK}>
          {t('child')}
        </text>
        <text x="15" y="310" fontSize="10" fill={INK}>
          {t('lesson')}
        </text>
        <line x1="15" y1="322" x2="199" y2="322" stroke={LINE} />
        <text x="15" y="343" fontSize="10" fill={MUTED}>
          {t('checkinLabel')}{' '}
          <tspan fill={GREEN} fontWeight="700">
            {t('checkinValue')}
          </tspan>
        </text>
      </g>
    </svg>
  )
}
