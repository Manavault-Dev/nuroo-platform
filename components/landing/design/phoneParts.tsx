import { useTranslations } from 'next-intl'

export const INK = '#0f1614'
export const MUTED = '#7c8581'
export const GREEN = '#3a6c60'
export const WHITE = '#ffffff'

export function Phone({ x, y, height }: { x: number; y: number; height: number }) {
  return (
    <g>
      <rect x={x} y={y} width="239" height={height} rx="40" fill="#101312" stroke="#6b706e" />
      <rect x={x + 9} y={y + 9} width="221" height={height - 18} rx="31" fill="#f3f6f4" />
    </g>
  )
}

/** Clock, island and signal bars of an iPhone, drawn over whatever is on the screen. */
export function StatusBar({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <text x={x + 28} y={y + 31} fontSize="10" fontWeight="600" fill={INK}>
        9:41
      </text>
      <rect x={x + 84} y={y + 16} width="70" height="21" rx="10.5" fill="#050606" />
      {[0, 1, 2, 3].map((bar) => (
        <rect
          key={bar}
          x={x + 172 + bar * 4}
          y={y + 29 - bar * 2}
          width="2.6"
          height={3 + bar * 2}
          fill={INK}
        />
      ))}
      <rect x={x + 196} y={y + 24} width="16" height="8" rx="2" fill={INK} />
    </g>
  )
}

function Chip(props: { x: number; y: number; width: number; label: string; active?: boolean }) {
  const { x, y, width, label, active } = props
  return (
    <g>
      <rect x={x} y={y} width={width} height="20" rx="10" fill={active ? GREEN : WHITE} />
      <text
        x={x + width / 2}
        y={y + 13}
        fontSize="7.5"
        fontWeight="600"
        textAnchor="middle"
        fill={active ? WHITE : INK}
      >
        {label}
      </text>
    </g>
  )
}

/** The gradients the screens use; `ids` keeps them apart when a page draws several pictures. */
export function PhoneGradients({ ids }: { ids: string }) {
  return (
    <>
      <linearGradient id={`${ids}-mint`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#cfe2dc" />
        <stop offset="1" stopColor="#f3f6f4" />
      </linearGradient>
      <linearGradient id={`${ids}-button`} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#57948a" />
        <stop offset="1" stopColor="#3a6c60" />
      </linearGradient>
    </>
  )
}

/** The booking form as a whole phone, drawn from 0,0 and 239 wide. */
export function BookingScreen({ ids, height = 478 }: { ids: string; height?: number }) {
  const t = useTranslations('landing.design.phones')
  const days = t('days').split('|')

  return (
    <g transform="translate(-212 -1)">
      <Phone x={212} y={1} height={height} />
      <rect x="221" y="10" width="221" height={height - 18} rx="31" fill={`url(#${ids}-mint)`} />
      <StatusBar x={212} y={1} />
      <circle cx="252" cy="54" r="10" fill={WHITE} />
      <text x="252" y="57.5" fontSize="10" textAnchor="middle" fill={INK}>
        ‹
      </text>
      <text x="336" y="57" fontSize="8.5" fontWeight="700" textAnchor="middle" fill={INK}>
        {t('booking')}
      </text>
      <rect x="241" y="71" width="191" height="37" rx="10" fill={WHITE} />
      <text x="249" y="86" fontSize="8.5" fontWeight="700" fill={INK}>
        {t('centre')}
      </text>
      <text x="249" y="98" fontSize="7" fill={MUTED}>
        {t('visit')}
      </text>

      <text x="241" y="123" fontSize="7.5" fontWeight="700" fill={INK}>
        {t('who')}
      </text>
      <Chip x={241} y={130} width={56} label={t('child')} active />
      <Chip x={302} y={130} width={60} label={t('add')} />
      <text x="241" y="166" fontSize="7.5" fontWeight="700" fill={INK}>
        {t('day')}
      </text>
      {days.map((day, i) => (
        <Chip key={day} x={241 + i * 39} y={174} width={35} label={day} active={i === 1} />
      ))}
      <text x="241" y="210" fontSize="7.5" fontWeight="700" fill={INK}>
        {t('time')}
      </text>
      {['10:00', '11:30', '14:00', '16:30'].map((time, i) => (
        <Chip key={time} x={241 + i * 39.5} y={218} width={36} label={time} active={i === 2} />
      ))}
      <text x="241" y="254" fontSize="7.5" fontWeight="700" fill={INK}>
        {t('format')}
      </text>
      <Chip x={241} y={262} width={37} label={t('offline')} active />
      <Chip x={282} y={262} width={44} label={t('online')} />
      <text x="241" y="298" fontSize="7.5" fontWeight="700" fill={INK}>
        {t('comment')}{' '}
        <tspan fontWeight="400" fill={MUTED}>
          {t('optional')}
        </tspan>
      </text>
      <rect x="241" y="306" width="191" height="27" rx="9" fill={WHITE} />
      <text x="249" y="322" fontSize="6.8" fill="#a5ada9">
        {t('placeholder')}
      </text>
      <rect x="241" y="341" width="191" height="30" rx="8" fill="#dfeae6" />
      <circle cx="251" cy="351" r="3.6" fill="none" stroke={GREEN} />
      <text x="260" y="353" fontSize="6.5" fill={GREEN}>
        {t('confirm')}
        <tspan x="260" dy="9">
          {t('reminder')}
        </tspan>
      </text>
      <rect x="241" y="426" width="191" height="26" rx="13" fill={`url(#${ids}-button)`} />
      <text x="336.5" y="442" fontSize="8" fontWeight="700" textAnchor="middle" fill={WHITE}>
        {t('send')}
      </text>
    </g>
  )
}
