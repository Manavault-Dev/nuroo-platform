'use client'

import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Search, Building2, User, Calendar, SlidersHorizontal } from 'lucide-react'
import { BookingPanel } from './BookingPanel'
import type { PanelOrg } from './booking-panel/bookingPanelHelpers'
import {
  ActiveTab,
  PublicCohort,
  PublicEvent,
  PublicOrg,
} from '@/components/marketplace/marketplaceTypes'
import { useCategoryLabel } from '@/components/marketplace/useCategoryLabel'
import { FilterDrawer } from '@/components/marketplace/FilterDrawer'
import { CategoryChip, EmptyMsg } from '@/components/marketplace/MarketplaceBits'
import { CenterCard, SpecialistCard } from '@/components/marketplace/OrgCards'
import { ProgramCard } from '@/components/marketplace/ProgramCard'
import { EventCard } from '@/components/marketplace/EventCard'

export function MarketplaceClient({
  locale,
  initialQuery = '',
  initialOrgs = [],
  initialCohorts = [],
  initialEvents = [],
}: {
  locale: string
  initialQuery?: string
  initialOrgs?: PublicOrg[]
  initialCohorts?: PublicCohort[]
  initialEvents?: PublicEvent[]
}) {
  const categoryLabel = useCategoryLabel()
  const searchParams = useSearchParams()

  // data — seeded from server-fetched props, no client fetch needed
  const [orgs] = useState<PublicOrg[]>(initialOrgs)
  const [cohorts] = useState<PublicCohort[]>(initialCohorts)
  const [events] = useState<PublicEvent[]>(initialEvents)

  // A tab exists only while its section has inventory, so an empty section is
  // never shown — and appears by itself as soon as an organization publishes
  // its first item. Centers is the core listing and is always available.
  const AVAILABLE_TABS: ActiveTab[] = [
    ...(orgs.some((o) => o.plan === 'nuroo') ? (['specialists'] as const) : []),
    'centers',
    ...(cohorts.length > 0 ? (['programs'] as const) : []),
    ...(events.length > 0 ? (['events'] as const) : []),
  ]
  const tabFromUrl = searchParams.get('tab') as ActiveTab | null
  const initialTab: ActiveTab =
    tabFromUrl && AVAILABLE_TABS.includes(tabFromUrl) ? tabFromUrl : 'centers'

  // ui
  const [activeTab, setActiveTab] = useState<ActiveTab>(initialTab)
  const [selectedOrg, setSelectedOrg] = useState<PanelOrg | null>(null)
  const [search, setSearch] = useState(initialQuery)
  const [filterOpen, setFilterOpen] = useState(false)

  // shared filters
  const [category, setCategory] = useState('all')
  const [format, setFormat] = useState<'all' | 'online' | 'offline' | 'hybrid'>('all')
  const [city, setCity] = useState('all')

  // org filters (specialists + centers)
  const [orgPriceMax, setOrgPriceMax] = useState<number | null>(null)
  const [orgAge, setOrgAge] = useState<number | null>(null)

  // programs-only filters
  const [priceMax, setPriceMax] = useState<number | null>(null)
  const [ageMin, setAgeMin] = useState<number | null>(null)
  const [hasSpots, setHasSpots] = useState(false)

  // derived lists
  // plan 'nuroo' = частник/специалист, 'nuroo_business' (или нет поля) = центр
  const specialists = useMemo(() => orgs.filter((o) => o.plan === 'nuroo'), [orgs])
  const centers = useMemo(() => orgs.filter((o) => o.plan !== 'nuroo'), [orgs])

  const categories = useMemo(() => {
    const set = new Set<string>()
    orgs.forEach((o) => o.categories.forEach((c) => set.add(c)))
    cohorts.forEach((cohort) => {
      if (cohort.category) set.add(cohort.category)
    })
    events.forEach((event) => {
      if (event.category) set.add(event.category)
    })
    return Array.from(set).slice(0, 10)
  }, [orgs, cohorts, events])

  const cities = useMemo(() => {
    const set = new Set<string>()
    orgs.forEach((o) => {
      if (o.city) set.add(o.city)
    })
    cohorts.forEach((c) => {
      if (c.city) set.add(c.city)
    })
    events.forEach((event) => {
      if (event.city) set.add(event.city)
    })
    return Array.from(set).sort()
  }, [orgs, cohorts, events])

  const applyOrgFilters = useCallback(
    (list: PublicOrg[]) => {
      let r = list
      if (search.trim()) {
        const q = search.toLowerCase()
        r = r.filter(
          (o) =>
            o.name.toLowerCase().includes(q) ||
            o.city?.toLowerCase().includes(q) ||
            o.description?.toLowerCase().includes(q) ||
            o.specialization?.toLowerCase().includes(q)
        )
      }
      if (category !== 'all')
        r = r.filter((o) => o.categories.some((c) => c.toLowerCase() === category.toLowerCase()))
      if (format === 'online') r = r.filter((o) => o.isOnline)
      if (format === 'offline') r = r.filter((o) => !o.isOnline)
      if (city !== 'all') r = r.filter((o) => o.city === city)
      if (orgPriceMax !== null)
        r = r.filter((o) => o.priceFrom == null || o.priceFrom <= orgPriceMax)
      if (orgAge !== null)
        r = r.filter(
          (o) =>
            (o.ageMin == null || o.ageMin <= orgAge) && (o.ageMax == null || o.ageMax >= orgAge)
        )
      return r
    },
    [category, city, format, orgAge, orgPriceMax, search]
  )

  const filteredSpecialists = useMemo(
    () => applyOrgFilters(specialists),
    [applyOrgFilters, specialists]
  )
  const filteredCenters = useMemo(() => applyOrgFilters(centers), [applyOrgFilters, centers])

  const filteredCohorts = useMemo(() => {
    let r = cohorts
    if (search.trim()) {
      const q = search.toLowerCase()
      r = r.filter((c) => c.title.toLowerCase().includes(q) || c.orgName?.toLowerCase().includes(q))
    }
    if (category !== 'all')
      r = r.filter((c) => c.category?.toLowerCase() === category.toLowerCase())
    if (format === 'online') r = r.filter((c) => c.format === 'online')
    if (format === 'offline') r = r.filter((c) => c.format === 'offline')
    if (format === 'hybrid') r = r.filter((c) => c.format === 'hybrid')
    if (city !== 'all') r = r.filter((c) => c.city === city)
    if (priceMax !== null) r = r.filter((c) => c.price <= priceMax)
    if (ageMin !== null) r = r.filter((c) => c.ageMin == null || c.ageMin >= ageMin)
    if (hasSpots) r = r.filter((c) => c.spotsLeft > 0)
    return r
  }, [cohorts, search, category, format, city, priceMax, ageMin, hasSpots])

  const filteredEvents = useMemo(() => {
    let r = events
    if (search.trim()) {
      const q = search.toLowerCase()
      r = r.filter(
        (event) =>
          event.title.toLowerCase().includes(q) ||
          event.orgName.toLowerCase().includes(q) ||
          event.description.toLowerCase().includes(q) ||
          event.location.toLowerCase().includes(q)
      )
    }
    if (category !== 'all')
      r = r.filter((event) => event.category?.toLowerCase() === category.toLowerCase())
    if (format !== 'all') r = r.filter((event) => event.format === format)
    if (city !== 'all') r = r.filter((event) => event.city === city)
    if (priceMax !== null) r = r.filter((event) => event.price <= priceMax)
    if (ageMin !== null) {
      r = r.filter(
        (event) =>
          (event.ageMin == null || event.ageMin <= ageMin) &&
          (event.ageMax == null || event.ageMax >= ageMin)
      )
    }
    if (hasSpots) r = r.filter((event) => event.spotsTotal === 0 || event.spotsLeft > 0)
    return r
  }, [events, search, category, format, city, priceMax, ageMin, hasSpots])

  const activeFiltersCount = [
    format !== 'all',
    city !== 'all',
    category !== 'all',
    activeTab === 'programs' || activeTab === 'events' ? priceMax !== null : orgPriceMax !== null,
    activeTab === 'programs' || activeTab === 'events' ? ageMin !== null : orgAge !== null,
    (activeTab === 'programs' || activeTab === 'events') && hasSpots,
  ].filter(Boolean).length

  const resetFilters = () => {
    setFormat('all')
    setCity('all')
    setCategory('all')
    setOrgPriceMax(null)
    setOrgAge(null)
    setPriceMax(null)
    setAgeMin(null)
    setHasSpots(false)
  }

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab)
    if ((tab === 'specialists' || tab === 'centers') && format === 'hybrid') {
      setFormat('all')
    }
  }

  const TABS: { id: ActiveTab; label: string; count: number }[] = (
    [
      { id: 'specialists', label: 'Специалисты', count: filteredSpecialists.length },
      { id: 'centers', label: 'Центры', count: filteredCenters.length },
      { id: 'programs', label: 'Программы', count: filteredCohorts.length },
      { id: 'events', label: 'Мероприятия', count: filteredEvents.length },
    ] satisfies { id: ActiveTab; label: string; count: number }[]
  ).filter((tab) => AVAILABLE_TABS.includes(tab.id))

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
      {/* ── Hero ── */}
      <div className="relative overflow-hidden bg-gradient-to-br from-primary-600 to-primary-700 text-white px-4 pt-24 pb-20 md:pt-28 md:pb-24">
        <div
          className="pointer-events-none absolute -top-20 -right-16 h-72 w-72 rounded-full bg-white/10 blur-3xl"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-amber-200/20 blur-3xl"
          aria-hidden
        />
        <div className="relative max-w-4xl mx-auto text-center">
          <h1 className="text-3xl md:text-4xl font-bold mb-3">
            Найдите лучшее для развития ребёнка
          </h1>
          <p className="text-primary-100 text-lg mb-10">
            Специалисты, центры и программы — с записью онлайн
          </p>
          <div className="relative max-w-xl mx-auto">
            <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Специалист, центр или программа…"
              className="w-full pl-14 pr-5 py-[18px] rounded-3xl text-gray-900 bg-white shadow-xl shadow-primary-900/20 focus:outline-none focus:ring-4 focus:ring-white/30 text-base"
            />
          </div>
        </div>
      </div>

      {/* Mobile booking panel — renders outside grid, fixed overlay */}
      {selectedOrg && (
        <div className="lg:hidden">
          <BookingPanel org={selectedOrg} locale={locale} onClose={() => setSelectedOrg(null)} />
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-8">
        {/* ── Tabs — a single tab is just a heading, so skip the bar ── */}
        {TABS.length > 1 && (
          <div className="flex gap-1 mb-6 bg-white dark:bg-gray-900 rounded-2xl p-1.5 border border-gray-100 dark:border-gray-800 w-fit shadow-sm overflow-x-auto">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold whitespace-nowrap transition-all ${
                  activeTab === tab.id
                    ? 'bg-primary-600 text-white shadow'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'
                }`}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${
                      activeTab === tab.id ? 'bg-white/20' : 'bg-gray-100 dark:bg-gray-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* ── Filter bar ── */}
        <div className="sticky top-14 md:top-16 z-30 -mx-4 px-4 pt-3 pb-2 bg-gray-50/95 dark:bg-gray-950/95 backdrop-blur-md border-b border-gray-100 dark:border-gray-800 mb-6">
          <div className="flex items-center gap-3">
            {/* Categories — horizontal scroll, no wrap */}
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none flex-1 min-w-0">
              <CategoryChip
                label="Все"
                active={category === 'all'}
                onClick={() => setCategory('all')}
              />
              {categories.map((cat) => (
                <CategoryChip
                  key={cat}
                  label={categoryLabel(cat)}
                  active={category === cat}
                  onClick={() => setCategory(cat)}
                />
              ))}
            </div>

            {/* Divider */}
            <div className="w-px h-6 bg-gray-200 dark:bg-gray-700 flex-shrink-0" />

            {/* Filter button — always visible, opens drawer */}
            <button
              onClick={() => setFilterOpen(true)}
              className={`flex items-center gap-2 h-9 px-4 rounded-full text-sm font-semibold border transition-all flex-shrink-0 whitespace-nowrap ${
                activeFiltersCount > 0
                  ? 'bg-primary-600 border-primary-600 text-white shadow-sm'
                  : 'bg-white dark:bg-gray-900 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-300 hover:border-gray-300 dark:hover:border-gray-500'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4" />
              Фильтры
              {activeFiltersCount > 0 && (
                <span className="flex items-center justify-center w-5 h-5 rounded-full bg-white/25 text-xs font-bold">
                  {activeFiltersCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* ── Filter Drawer ── */}
        <FilterDrawer
          open={filterOpen}
          onClose={() => setFilterOpen(false)}
          activeTab={activeTab}
          format={format}
          onFormat={setFormat}
          city={city}
          onCity={setCity}
          cities={cities}
          orgAge={orgAge}
          onOrgAge={setOrgAge}
          orgPriceMax={orgPriceMax}
          onOrgPriceMax={setOrgPriceMax}
          ageMin={ageMin}
          onAgeMin={setAgeMin}
          priceMax={priceMax}
          onPriceMax={setPriceMax}
          hasSpots={hasSpots}
          onHasSpots={setHasSpots}
          activeFiltersCount={activeFiltersCount}
          onReset={resetFilters}
        />

        {/* ── Content ── */}

        {/* ── Split layout: cards + booking panel ── */}
        <div
          className={`flex gap-6 items-start transition-all duration-300 ${selectedOrg ? 'flex-col lg:flex-row' : ''}`}
        >
          {/* Cards grid */}
          <div
            className={`min-w-0 transition-all duration-300 ${selectedOrg ? 'lg:flex-1' : 'w-full'}`}
          >
            {activeTab === 'specialists' &&
              (filteredSpecialists.length === 0 ? (
                <EmptyMsg
                  icon={<User className="w-12 h-12 text-gray-300 mx-auto mb-4" />}
                  text="Специалисты не найдены"
                  hint="Попробуйте изменить фильтры или поиск"
                />
              ) : (
                <div
                  className={`grid gap-5 ${selectedOrg ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}
                >
                  {filteredSpecialists.map((org) => (
                    <SpecialistCard
                      key={org.id}
                      org={org}
                      catLabel={categoryLabel}
                      selected={selectedOrg?.id === org.id}
                      onSelect={() => setSelectedOrg(selectedOrg?.id === org.id ? null : org)}
                    />
                  ))}
                </div>
              ))}

            {activeTab === 'centers' &&
              (filteredCenters.length === 0 ? (
                <EmptyMsg
                  icon={<Building2 className="w-12 h-12 text-gray-300 mx-auto mb-4" />}
                  text="Центры не найдены"
                  hint="Попробуйте изменить фильтры или поиск"
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredCenters.map((org) => (
                    <CenterCard key={org.id} org={org} locale={locale} catLabel={categoryLabel} />
                  ))}
                </div>
              ))}

            {activeTab === 'programs' &&
              (filteredCohorts.length === 0 ? (
                <EmptyMsg
                  icon={<Calendar className="w-12 h-12 text-gray-300 mx-auto mb-4" />}
                  text="Программы не найдены"
                  hint="Попробуйте изменить фильтры или поиск"
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredCohorts.map((cohort) => (
                    <ProgramCard key={cohort.id} cohort={cohort} />
                  ))}
                </div>
              ))}

            {activeTab === 'events' &&
              (filteredEvents.length === 0 ? (
                <EmptyMsg
                  icon={<Calendar className="w-12 h-12 text-gray-300 mx-auto mb-4" />}
                  text={events.length === 0 ? 'Мероприятий пока нет' : 'Мероприятия не найдены'}
                  hint={
                    events.length === 0
                      ? 'Скоро здесь появятся мастер-классы, вебинары и открытые занятия'
                      : 'Попробуйте изменить фильтры или поиск'
                  }
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredEvents.map((event) => (
                    <EventCard key={event.id} event={event} />
                  ))}
                </div>
              ))}
          </div>

          {/* Booking panel */}
          {selectedOrg && (
            <div className="hidden lg:block w-[360px] xl:w-[400px] flex-shrink-0">
              <BookingPanel
                org={selectedOrg}
                locale={locale}
                onClose={() => setSelectedOrg(null)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
