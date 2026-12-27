import { Bell, BookOpen, Heart, MessageSquare, Users, Zap } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { GREEN, INK, MUTED, Phone, StatusBar, WHITE } from './phoneParts'

/**
 * Screens of the app as whole phones, each drawn from 0,0 and 239 wide. `ids` keeps gradients and
 * clip paths apart when a page draws several. All names and numbers on them are invented.
 */

const ROWS = [
  { key: 'services', y: 376, colour: '#fbe9dc', ink: '#b9672f', glyph: '☺' },
  { key: 'reviews', y: 407, colour: '#fbf0d3', ink: '#a87c14', glyph: '☆' },
  { key: 'before', y: 439, colour: '#e3ebfb', ink: '#3b62b8', glyph: 'i' },
] as const

const AREAS = [
  { key: 'area1', colour: '#fbe9dc', ink: '#b9672f', icon: MessageSquare, attention: true },
  { key: 'area2', colour: '#e3ebfb', ink: '#3b62b8', icon: Zap, attention: false },
  { key: 'area3', colour: '#fdeaef', ink: '#b23a5c', icon: Heart, attention: false },
  { key: 'area4', colour: '#e3efea', ink: '#2f6457', icon: Users, attention: false },
  { key: 'area5', colour: '#e8eafb', ink: '#4a53b8', icon: BookOpen, attention: false },
] as const

const MATCHES = [
  { n: 1, image: '/cat-centers.webp', full: true },
  { n: 2, image: '/cat-specialists.webp', full: true },
  { n: 3, image: '/cat-groups.webp', full: false },
] as const

/** A centre's page in the catalogue, 499 tall. */
export function CentreScreen({ ids }: { ids: string }) {
  const t = useTranslations('landing.design.phones')

  return (
    <g transform="translate(0 -57)">
      <clipPath id={`${ids}-photo`}>
        <path d="M9 209V97q0-31 31-31h159q31 0 31 31v112z" />
      </clipPath>
      <Phone x={0} y={57} height={499} />
      <image
        href="/cat-centers.webp"
        x="9"
        y="66"
        width="221"
        height="150"
        preserveAspectRatio="xMidYMin slice"
        clipPath={`url(#${ids}-photo)`}
      />
      <rect x="84" y="73" width="70" height="21" rx="10.5" fill="#050606" />
      <text x="28" y="88" fontSize="10" fontWeight="600" fill={INK}>
        9:41
      </text>
      {[30, 183, 208].map((cx) => (
        <circle key={cx} cx={cx} cy="111" r="11" fill={WHITE} />
      ))}
      <text x="30" y="114.5" fontSize="11" textAnchor="middle" fill={INK}>
        ‹
      </text>
      <text x="183" y="115" fontSize="11" textAnchor="middle" fill={INK}>
        ↑
      </text>
      <text x="208" y="115" fontSize="11" textAnchor="middle" fill="#b23a5c">
        ♡
      </text>

      <path d="M9 213q0-16 16-16h189q16 0 16 16v303q0 31-31 31H40q-31 0-31-31z" fill="#f3f6f4" />
      <text x="19" y="221" fontSize="15" fontWeight="700" fill={INK}>
        {t('centre')}
      </text>
      <text x="19" y="235" fontSize="7.2" fill={MUTED}>
        {t('about')}
      </text>
      <rect x="19" y="243" width="47" height="14" rx="7" fill="#e3ebfb" />
      <text x="42.5" y="252.5" fontSize="7" fontWeight="600" textAnchor="middle" fill="#3b62b8">
        {t('verified')}
      </text>
      <rect x="70" y="243" width="43" height="14" rx="7" fill="#fbf0d3" />
      <text x="91.5" y="252.5" fontSize="7" fontWeight="600" textAnchor="middle" fill="#8a6510">
        ★ {t('rating')}
      </text>
      <rect x="117" y="243" width="36" height="14" rx="7" fill="#e3efea" />
      <text x="135" y="252.5" fontSize="7" fontWeight="600" textAnchor="middle" fill={GREEN}>
        {t('ages')}
      </text>

      <rect x="19" y="265" width="201" height="58" rx="9" fill="#e6f1ed" stroke="#cfe3dc" />
      <text x="27" y="277" fontSize="7" fontWeight="700" fill={GREEN}>
        {t('whyTitle')}
      </text>
      <text x="27" y="289" fontSize="7" fill={INK}>
        {t('why1')}
        <tspan x="27" dy="10">
          {t('why2')}
        </tspan>
        <tspan x="27" dy="10">
          {t('why3')}
        </tspan>
      </text>

      {(['price', 'hours', 'length'] as const).map((key, i) => (
        <g key={key}>
          <rect x={19 + i * 68.5} y="329" width="64" height="31" rx="8" fill={WHITE} />
          <text
            x={51 + i * 68.5}
            y="342"
            fontSize="8.2"
            fontWeight="700"
            textAnchor="middle"
            fill={INK}
          >
            {t(`${key}Value`)}
          </text>
          <text x={51 + i * 68.5} y="353" fontSize="6.2" textAnchor="middle" fill={MUTED}>
            {t(`${key}Label`)}
          </text>
        </g>
      ))}

      <rect x="19" y="366" width="201" height="97" rx="11" fill={WHITE} />
      {ROWS.map(({ key, y, colour, ink, glyph }) => (
        <g key={key}>
          <rect x="27" y={y - 2} width="19" height="19" rx="5" fill={colour} />
          <text x="36.5" y={y + 11} fontSize="9" textAnchor="middle" fill={ink}>
            {glyph}
          </text>
          <text x="53" y={y + 6} fontSize="7.4" fontWeight="700" fill={INK}>
            {t(`${key}Title`)}
          </text>
          <text x="53" y={y + 15} fontSize="6.4" fill={MUTED}>
            {t(`${key}Text`)}
          </text>
          <text x="210" y={y + 11} fontSize="11" textAnchor="middle" fill={MUTED}>
            ›
          </text>
        </g>
      ))}

      <circle cx="32" cy="515" r="13" fill="#e3efea" />
      <path d="M26 510h12v8h-7l-3 3v-3h-2z" fill="none" stroke={GREEN} />
      <circle cx="64" cy="515" r="13" fill="#e3eaf8" />
      <g fill="none" stroke="#3b62b8">
        <circle cx="64" cy="515" r="6" />
        <path d="M58 515h12M64 509q5 6 0 12q-5-6 0-12" />
      </g>
      <rect x="83" y="502" width="137" height="26" rx="13" fill={`url(#${ids}-button)`} />
      <text x="151.5" y="518" fontSize="8" fontWeight="700" textAnchor="middle" fill={WHITE}>
        {t('book')}
      </text>
    </g>
  )
}

/** The parent's home screen: the child, the check-in result and the areas. */
export function ChildScreen({ ids, height = 499 }: { ids: string; height?: number }) {
  const t = useTranslations('landing.design.child')

  return (
    <g>
      <linearGradient id={`${ids}-green`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#57948a" />
        <stop offset="1" stopColor="#2f5c51" />
      </linearGradient>
      <Phone x={0} y={0} height={height} />
      <StatusBar x={0} y={0} />
      <image href="/Logo.svg" x="20" y="46" width="24" height="24" />
      <text x="51" y="55" fontSize="7.5" fill={MUTED}>
        {t('yourChild')}
      </text>
      <text x="51" y="68" fontSize="10.5" fontWeight="700" fill={INK}>
        {t('name')}
      </text>
      {[180, 208].map((cx) => (
        <circle key={cx} cx={cx} cy="58" r="11.5" fill={WHITE} />
      ))}
      <Bell x="174" y="52" width="12" height="12" color={INK} aria-hidden="true" />
      <Users x="202" y="52" width="12" height="12" color={INK} aria-hidden="true" />

      <rect x="19" y="81" width="201" height="116" rx="12" fill={`url(#${ids}-green)`} />
      <text x="29" y="96" fontSize="7" fill={WHITE} opacity="0.75">
        {t('passed')}
      </text>
      <text x="29" y="110" fontSize="10.5" fontWeight="700" fill={WHITE}>
        {t('focus1')}
        <tspan x="29" dy="13">
          {t('focus2')}
        </tspan>
      </text>
      <text x="29" y="139" fontSize="6.8" fill={WHITE} opacity="0.8">
        {t('rest1')}
        <tspan x="29" dy="10">
          {t('rest2')}
        </tspan>
      </text>
      <rect x="29" y="162" width="181" height="26" rx="13" fill={WHITE} />
      <text x="119.5" y="178" fontSize="8" fontWeight="700" textAnchor="middle" fill={GREEN}>
        {t('matches')}
      </text>

      <rect x="19" y="205" width="201" height="145" rx="12" fill={WHITE} />
      <text x="29" y="221" fontSize="8" fontWeight="700" fill={INK}>
        {t('areas')}
      </text>
      {AREAS.map(({ key, colour, ink, icon: Icon, attention }, i) => {
        const y = 229 + i * 24.5
        const width = attention ? 66 : 38
        return (
          <g key={key}>
            <rect x="28" y={y} width="17" height="17" rx="5" fill={colour} />
            <Icon x="31.5" y={y + 3.5} width="10" height="10" color={ink} aria-hidden="true" />
            <text x="51" y={y + 11.5} fontSize="7.6" fill={INK}>
              {t(key)}
            </text>
            <rect
              x={211 - width}
              y={y + 2}
              width={width}
              height="13"
              rx="6.5"
              fill={attention ? '#fbf0d3' : '#e3efea'}
            />
            <text
              x={211 - width / 2}
              y={y + 11}
              fontSize="6.4"
              textAnchor="middle"
              fill={attention ? '#8a6510' : GREEN}
            >
              {t(attention ? 'attention' : 'fine')}
            </text>
          </g>
        )
      })}

      <rect x="19" y="358" width="201" height="50" rx="12" fill={WHITE} />
      <text x="29" y="373" fontSize="7.6" fontWeight="700" fill={INK}>
        {t('typical')}
      </text>
      <text x="29" y="386" fontSize="6.6" fill={MUTED}>
        {t('typical1')}
        <tspan x="29" dy="10">
          {t('typical2')}
        </tspan>
      </text>
      {height < 499 ? (
        <>
          <circle cx="119.5" cy="433" r="15" fill={WHITE} />
          <image href="/Logo.svg" x="108" y="421.5" width="23" height="23" />
        </>
      ) : (
        <TabBar active={0} />
      )}
    </g>
  )
}

/** The bar at the foot of the app: path, search, the assistant, plan, profile. */
export function TabBar({ active }: { active: number }) {
  const t = useTranslations('landing.design.family.match')
  const tabs = t('tabs').split('|')

  return (
    <g>
      <rect x="18" y="447" width="203" height="38" rx="19" fill={WHITE} />
      {tabs.map((tab, i) => {
        const x = 39 + i * 40.3
        return (
          <g key={tab}>
            {i === active && (
              <rect x={x - 17} y="451" width="34" height="30" rx="12" fill={GREEN} />
            )}
            {i === 2 ? (
              <image href="/Logo.svg" x={x - 12} y="439" width="24" height="24" />
            ) : (
              <circle
                cx={x}
                cy="461"
                r="4"
                fill="none"
                stroke={i === active ? WHITE : MUTED}
                strokeWidth="1.3"
              />
            )}
            <text
              x={x}
              y="476"
              fontSize="6"
              textAnchor="middle"
              fill={i === active ? WHITE : MUTED}
            >
              {tab}
            </text>
          </g>
        )
      })}
    </g>
  )
}

/** The specialists picked for the child. */
export function MatchScreen({ ids }: { ids: string }) {
  const t = useTranslations('landing.design.family.match')

  return (
    <g>
      <Phone x={0} y={0} height={499} />
      <rect x="9" y="9" width="221" height="481" rx="31" fill={`url(#${ids}-mint)`} />
      <StatusBar x={0} y={0} />
      <circle cx="33" cy="57" r="10" fill={WHITE} />
      <text x="33" y="60.5" fontSize="10" textAnchor="middle" fill={INK}>
        ‹
      </text>
      <text x="124" y="60" fontSize="8.5" fontWeight="700" textAnchor="middle" fill={INK}>
        {t('title')}
      </text>
      <rect x="22" y="78" width="72" height="20" rx="10" fill={GREEN} />
      <rect x="99" y="78" width="52" height="20" rx="10" fill={WHITE} />
      <rect x="156" y="78" width="48" height="20" rx="10" fill={WHITE} />
      {(['tag1', 'tag2', 'tag3'] as const).map((key, i) => (
        <text
          key={key}
          x={[58, 125, 180][i]}
          y="91"
          fontSize="7.2"
          fontWeight="600"
          textAnchor="middle"
          fill={i ? INK : WHITE}
        >
          {t(key)}
        </text>
      ))}
      <text x="22" y="114" fontSize="7" fill={MUTED}>
        {t('count')}
      </text>
      {MATCHES.map(({ n, image, full }, i) => {
        const y = 123 + i * 65
        return (
          <g key={n}>
            <rect x="19" y={y} width="201" height="58" rx="11" fill={WHITE} />
            <clipPath id={`${ids}-match-${n}`}>
              <rect x="27" y={y + 8} width="42" height="42" rx="9" />
            </clipPath>
            <image
              href={image}
              x="27"
              y={y + 8}
              width="42"
              height="42"
              preserveAspectRatio="xMidYMid slice"
              clipPath={`url(#${ids}-match-${n})`}
            />
            <text x="77" y={y + 18} fontSize="8.4" fontWeight="700" fill={INK}>
              {t(`name${n}`)}
            </text>
            <text x="77" y={y + 29} fontSize="6.4" fill={MUTED}>
              {t(`meta${n}`)}
            </text>
            <rect
              x="77"
              y={y + 36}
              width="38"
              height="13"
              rx="6.5"
              fill={full ? '#e3efea' : '#fbf0d3'}
            />
            <text
              x="96"
              y={y + 45}
              fontSize="6"
              fontWeight="600"
              textAnchor="middle"
              fill={full ? GREEN : '#8a6510'}
            >
              {t(full ? 'fit' : 'partly')}
            </text>
            <text x="121" y={y + 45.5} fontSize="7" fontWeight="700" fill={INK}>
              {t(`price${n}`)}
            </text>
            <text x="206" y={y + 17} fontSize="10" textAnchor="middle" fill="#b23a5c">
              ♡
            </text>
          </g>
        )
      })}
      <text x="119.5" y="332" fontSize="7.2" fontWeight="600" textAnchor="middle" fill={GREEN}>
        {t('more')}
      </text>
      <rect x="19" y="410" width="201" height="28" rx="14" fill={INK} />
      <text x="119.5" y="427.5" fontSize="8" fontWeight="700" textAnchor="middle" fill={WHITE}>
        {t('compare')}
      </text>
      <TabBar active={1} />
    </g>
  )
}

/** The assistant's first screen. */
export function NuriScreen({ ids }: { ids: string }) {
  const t = useTranslations('landing.design.family.nuriScreen')

  return (
    <g>
      <Phone x={0} y={0} height={499} />
      <rect x="9" y="9" width="221" height="481" rx="31" fill={`url(#${ids}-mint)`} />
      <StatusBar x={0} y={0} />
      <text x="22" y="62" fontSize="17" fontWeight="700" fill={GREEN}>
        {t('title')}
      </text>
      <text x="22" y="76" fontSize="7" fill={MUTED}>
        {t('subtitle')}
      </text>
      <circle cx="119.5" cy="131" r="46" fill="#d8ebe5" />
      <image href="/mascot-3.svg" x="78" y="90" width="83" height="83" />
      <text x="22" y="197" fontSize="7.4" fontWeight="700" fill={INK}>
        {t('hints')}
      </text>
      {[1, 2, 3, 4, 5].map((n) => {
        const y = 206 + (n - 1) * 36
        return (
          <g key={n}>
            <rect x="19" y={y} width="201" height="31" rx="10" fill={WHITE} />
            <rect x="27" y={y + 7} width="17" height="17" rx="5" fill="#fbe9dc" />
            <text x="35.5" y={y + 19} fontSize="9" textAnchor="middle" fill="#b9672f">
              ✦
            </text>
            <text x="51" y={y + 18.5} fontSize="6.6" fill={INK}>
              {t(`hint${n}`)}
            </text>
          </g>
        )
      })}
      <rect x="19" y="403" width="201" height="28" rx="14" fill={WHITE} />
      <text x="30" y="420" fontSize="6.6" fill="#a5ada9">
        {t('input')}
      </text>
      <circle cx="205" cy="417" r="9" fill="#cbdcd6" />
      <TabBar active={2} />
    </g>
  )
}
