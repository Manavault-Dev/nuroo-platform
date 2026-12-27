import { useTranslations } from 'next-intl'
import { BookingScreen, GREEN, INK, MUTED, PhoneGradients, WHITE } from './phoneParts'
import { ChildScreen } from './screens'

/** The three pictures of the cabinet block. Illustrations: every name and number is invented. */

const PALE = '#dfeae6'
const LINE = '#e6e6e1'

function Picture({
  label,
  fill,
  children,
}: {
  label: string
  fill: string
  children: React.ReactNode
}) {
  return (
    <svg viewBox="0 0 563 551" className="h-auto w-full" role="img" aria-label={label}>
      <rect width="563" height="551" rx="32" fill={fill} />
      {children}
    </svg>
  )
}

function Card({ x, y, width, height }: { x: number; y: number; width: number; height: number }) {
  return (
    <g>
      <rect x={x + 2} y={y + 9} width={width} height={height} rx="18" fill="#000" opacity="0.07" />
      <rect x={x} y={y} width={width} height={height} rx="18" fill={WHITE} />
    </g>
  )
}

/** column, row, name, note, rows tall, filled */
const WEEK = [
  [0, 0, 'alex', 'speech', 1, true],
  [1, 1, 'maria', 'firstVisit', 1, false],
  [2, 0, 'daniyar', 'online', 1, true],
  [3, 1, 'alex', 'speech', 1, true],
  [2, 2, 'group', 'ages', 1.45, false],
] as const

export function WeekPicture() {
  const t = useTranslations('landing.design.week')
  const days = t('days').split(' ')

  return (
    <Picture label={t('alt')} fill="#e9ebe8">
      <defs>
        <PhoneGradients ids="week" />
        <clipPath id="week-panel">
          <rect width="563" height="551" rx="32" />
        </clipPath>
      </defs>
      <Card x={35} y={54} width={373} height={307} />
      <text x="53" y="88" fontSize="12.5" fontWeight="700" fill={INK}>
        {t('title')}
      </text>
      <text x="390" y="88" fontSize="12" textAnchor="end" fill={MUTED}>
        {t('count')}
      </text>
      {days.map((day, i) => (
        <text key={day} x={86 + i * 67.5} y="112" fontSize="10.5" textAnchor="middle" fill={MUTED}>
          {day}
        </text>
      ))}
      {[121, 165, 210, 254, 299, 343].map((y) => (
        <line key={y} x1="53" y1={y} x2="390" y2={y} stroke={LINE} />
      ))}
      {WEEK.map(([column, row, name, note, tall, filled]) => {
        const x = 55 + column * 67.5
        const y = 125 + row * 44.5
        return (
          <g key={`${column}-${row}`}>
            <rect x={x} y={y} width="62" height={40 * tall} rx="7" fill={filled ? GREEN : PALE} />
            <text x={x + 8} y={y + 16} fontSize="10" fontWeight="700" fill={filled ? WHITE : INK}>
              {t(name)}
            </text>
            <text x={x + 8} y={y + 30} fontSize="10" fill={filled ? WHITE : INK} opacity="0.85">
              {t(note)}
            </text>
          </g>
        )
      })}

      <g clipPath="url(#week-panel)">
        <g transform="translate(295 113) scale(0.9)">
          <BookingScreen ids="week" />
        </g>
      </g>

      <rect x="71" y="464" width="251" height="42" rx="11" fill={INK} />
      <path d="M89 485l4 4 8-8" fill="none" stroke="#8ec7b6" strokeWidth="1.8" />
      <text x="112" y="489.5" fontSize="12" fill={WHITE}>
        {t('booked')}
      </text>
    </Picture>
  )
}

export function RemindersPicture() {
  const t = useTranslations('landing.design.reminders')
  const date = { x: 101, fontSize: 11, fill: MUTED }
  const title = { x: 177, fontSize: 13, fontWeight: 700, fill: INK }
  const body = { x: 177, fontSize: 12, fill: '#4b524f' }

  return (
    <Picture label={t('alt')} fill="#e9e6df">
      <Card x={79} y={64} width={416} height={320} />
      <text x="101" y="95" fontSize="12" fontWeight="700" fill={INK}>
        {t('lesson')}
      </text>
      <text x="473" y="95" fontSize="12" textAnchor="end" fill={MUTED}>
        {t('who')}
      </text>
      {[108, 222, 308].map((y) => (
        <line key={y} x1="101" y1={y} x2="473" y2={y} stroke={LINE} />
      ))}

      <text y="134" {...date}>
        {t('when1')}
      </text>
      <text y="136" {...title}>
        {t('title1')}
      </text>
      <text y="156" {...body}>
        {t('text1a')}
        <tspan x="177" dy="18">
          {t('text1b')}
        </tspan>
      </text>
      <path d="M179 196l3 3 6-6" fill="none" stroke={GREEN} strokeWidth="1.6" />
      <text x="195" y="200" fontSize="11.5" fill={GREEN}>
        {t('confirmed')}
      </text>

      <text y="248" {...date}>
        {t('when2')}
      </text>
      <text y="249" {...title}>
        {t('title2')}
      </text>
      <text y="269" {...body}>
        {t('text2a')}
        <tspan x="177" dy="18">
          {t('text2b')}
        </tspan>
      </text>

      <text y="335" {...date}>
        {t('when3')}
      </text>
      <text y="336" {...title}>
        Google Meet
      </text>
      <text y="356" {...body}>
        {t('joined')}
      </text>

      <rect x="79" y="412" width="203" height="95" rx="14" fill={INK} />
      <text x="95" y="440" fontSize="11" fill="#9aa39f">
        {t('sent')}
      </text>
      <text x="95" y="480" fontSize="30" fontWeight="700" fill={WHITE}>
        14
      </text>
      <rect x="293" y="412" width="202" height="95" rx="14" fill={WHITE} />
      <text x="309" y="440" fontSize="11" fill={MUTED}>
        {t('answered')}
      </text>
      <text x="309" y="480" fontSize="30" fontWeight="700" fill={GREEN}>
        12
      </text>
    </Picture>
  )
}

const HISTORY = [1, 2, 3] as const

export function ChildPicture() {
  const t = useTranslations('landing.design.child')

  return (
    <Picture label={t('alt')} fill="#e9ebe8">
      <defs>
        <clipPath id="child-panel">
          <rect width="563" height="551" rx="32" />
        </clipPath>
      </defs>
      <Card x={44} y={53} width={417} height={350} />
      <circle cx="88" cy="97" r="23" fill={PALE} />
      <text x="88" y="101.5" fontSize="13" fontWeight="700" textAnchor="middle" fill={GREEN}>
        {t('initials')}
      </text>
      <text x="124" y="94" fontSize="16" fontWeight="700" fill={INK}>
        {t('name')}
      </text>
      <text x="124" y="113" fontSize="11.5" fill={MUTED}>
        {t('meta')}
      </text>
      {(['chip1', 'chip2', 'chip3'] as const).map((key, i) => {
        const x = [65, 188, 314][i]
        const width = [117, 120, 120][i]
        return (
          <g key={key}>
            <rect x={x} y="136" width={width} height="28" rx="14" fill={i ? '#efeee9' : INK} />
            <text
              x={x + width / 2}
              y="154"
              fontSize="10.5"
              textAnchor="middle"
              fill={i ? '#4b524f' : WHITE}
            >
              {t(key)}
            </text>
          </g>
        )
      })}
      {HISTORY.map((n) => {
        const y = 108 + n * 68
        return (
          <g key={n}>
            <line x1="65" y1={y} x2="440" y2={y} stroke={LINE} />
            <text x="65" y={y + 27} fontSize="11" fill={MUTED}>
              {t(`date${n}`)}
            </text>
            <text x="140" y={y + 28} fontSize="13" fontWeight="700" fill={INK}>
              {t(`entry${n}`)}
            </text>
            <text x="140" y={y + 49} fontSize="12" fill="#4b524f">
              {t(`note${n}`)}
            </text>
          </g>
        )
      })}

      {/* the parent's home screen */}
      <g clipPath="url(#child-panel)">
        <g transform="translate(327 163) scale(0.862)">
          <ChildScreen ids="child" height={480} />
        </g>
      </g>
    </Picture>
  )
}
