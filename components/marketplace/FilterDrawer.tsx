'use client'

import { useState } from 'react'
import { Search, X } from 'lucide-react'
import { ActiveTab } from '@/components/marketplace/marketplaceTypes'

// ─── Filter Drawer ────────────────────────────────────────────────────────────

export interface FilterDrawerProps {
  open: boolean
  onClose: () => void
  activeTab: ActiveTab
  format: 'all' | 'online' | 'offline' | 'hybrid'
  onFormat: (v: 'all' | 'online' | 'offline' | 'hybrid') => void
  city: string
  onCity: (v: string) => void
  cities: string[]
  orgAge: number | null
  onOrgAge: (v: number | null) => void
  orgPriceMax: number | null
  onOrgPriceMax: (v: number | null) => void
  ageMin: number | null
  onAgeMin: (v: number | null) => void
  priceMax: number | null
  onPriceMax: (v: number | null) => void
  hasSpots: boolean
  onHasSpots: (v: boolean) => void
  activeFiltersCount: number
  onReset: () => void
}

export function FilterDrawer({
  open,
  onClose,
  activeTab,
  format,
  onFormat,
  city,
  onCity,
  cities,
  orgAge,
  onOrgAge,
  orgPriceMax,
  onOrgPriceMax,
  ageMin,
  onAgeMin,
  priceMax,
  onPriceMax,
  hasSpots,
  onHasSpots,
  activeFiltersCount,
  onReset,
}: FilterDrawerProps) {
  const currentAge = activeTab === 'programs' || activeTab === 'events' ? ageMin : orgAge
  const setCurrentAge = activeTab === 'programs' || activeTab === 'events' ? onAgeMin : onOrgAge
  const currentPrice = activeTab === 'programs' || activeTab === 'events' ? priceMax : orgPriceMax
  const setCurrentPrice =
    activeTab === 'programs' || activeTab === 'events' ? onPriceMax : onOrgPriceMax
  const priceOptions =
    activeTab === 'programs' || activeTab === 'events'
      ? [2000, 3500, 5000, 7000, 10000, 15000, 20000]
      : [1000, 2000, 3500, 5000, 7000, 10000]
  const formatOptions =
    activeTab === 'programs' || activeTab === 'events'
      ? (['all', 'online', 'offline', 'hybrid'] as const)
      : (['all', 'online', 'offline'] as const)
  const ages = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14]
  const ageLabel = (a: number) => `${a} ${a === 1 ? 'год' : a < 5 ? 'года' : 'лет'}`

  return (
    <>
      {/* Backdrop */}
      <div
        className={`fixed inset-0 z-40 bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${
          open ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={onClose}
      />

      {/* Drawer */}
      <div
        className={`fixed top-0 right-0 bottom-0 z-50 w-full sm:w-[420px] bg-white dark:bg-gray-900 shadow-2xl flex flex-col transition-transform duration-300 ease-out ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 dark:border-gray-800">
          <div>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">Фильтры</h2>
            {activeFiltersCount > 0 && (
              <p className="text-xs text-primary-600 dark:text-primary-400 mt-0.5">
                {activeFiltersCount}{' '}
                {activeFiltersCount === 1
                  ? 'фильтр'
                  : activeFiltersCount < 5
                    ? 'фильтра'
                    : 'фильтров'}{' '}
                применено
              </p>
            )}
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <X className="w-5 h-5 text-gray-500" />
          </button>
        </div>

        {/* Body — scrollable */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-8">
          {/* Format */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-3">
              Формат
            </p>
            <div className="grid grid-cols-2 gap-2">
              {formatOptions.map((f) => (
                <button
                  key={f}
                  onClick={() => onFormat(f)}
                  className={`py-3 rounded-xl text-sm font-semibold border-2 transition-all ${
                    format === f
                      ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-600'
                  }`}
                >
                  {f === 'all'
                    ? 'Все'
                    : f === 'online'
                      ? 'Онлайн'
                      : f === 'offline'
                        ? 'Офлайн'
                        : 'Гибрид'}
                </button>
              ))}
            </div>
          </div>

          {/* City */}
          {cities.length > 0 && <CityFilter city={city} onCity={onCity} cities={cities} />}

          {/* Age */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                Возраст ребёнка
              </p>
              {currentAge !== null && (
                <span className="text-xs font-semibold text-primary-600 dark:text-primary-400">
                  {ageLabel(currentAge)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <FilterPill
                label="Любой"
                active={currentAge === null}
                onClick={() => setCurrentAge(null)}
              />
              {ages.map((a) => (
                <FilterPill
                  key={a}
                  label={ageLabel(a)}
                  active={currentAge === a}
                  onClick={() => setCurrentAge(a)}
                />
              ))}
            </div>
          </div>

          {/* Price */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                Бюджет
              </p>
              {currentPrice !== null && (
                <span className="text-xs font-semibold text-primary-600 dark:text-primary-400">
                  до {currentPrice.toLocaleString('ru-RU')} KGS
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <FilterPill
                label="Любая цена"
                active={currentPrice === null}
                onClick={() => setCurrentPrice(null)}
              />
              {priceOptions.map((p) => (
                <FilterPill
                  key={p}
                  label={`до ${p.toLocaleString('ru-RU')} KGS`}
                  active={currentPrice === p}
                  onClick={() => setCurrentPrice(p)}
                />
              ))}
            </div>
          </div>

          {/* Spots — programs and events */}
          {(activeTab === 'programs' || activeTab === 'events') && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-3">
                Доступность
              </p>
              <button
                onClick={() => onHasSpots(!hasSpots)}
                className={`w-full flex items-center justify-between px-5 py-4 rounded-xl border-2 transition-all ${
                  hasSpots
                    ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/30'
                    : 'border-gray-200 dark:border-gray-700 hover:border-gray-300'
                }`}
              >
                <div className="text-left">
                  <p
                    className={`text-sm font-semibold ${hasSpots ? 'text-primary-700 dark:text-primary-300' : 'text-gray-700 dark:text-gray-300'}`}
                  >
                    Только с местами
                  </p>
                  <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                    Показать {activeTab === 'events' ? 'мероприятия' : 'программы'}, куда можно
                    записаться
                  </p>
                </div>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                    hasSpots
                      ? 'bg-primary-600 border-primary-600'
                      : 'border-gray-300 dark:border-gray-600'
                  }`}
                >
                  {hasSpots && <div className="w-2 h-2 rounded-full bg-white" />}
                </div>
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-100 dark:border-gray-800 flex items-center gap-3">
          <button
            onClick={() => {
              onReset()
              onClose()
            }}
            disabled={activeFiltersCount === 0}
            className="shrink-0 px-5 py-3 rounded-xl text-sm font-semibold border-2 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300 hover:border-gray-300 disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap"
          >
            Сбросить {activeFiltersCount > 0 ? `(${activeFiltersCount})` : ''}
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-3 rounded-xl text-sm font-semibold bg-primary-600 hover:bg-primary-700 text-white transition-colors whitespace-nowrap"
          >
            Показать результаты
          </button>
        </div>
      </div>
    </>
  )
}

// ─── CityFilter ───────────────────────────────────────────────────────────────

export function CityFilter({
  city,
  onCity,
  cities,
}: {
  city: string
  onCity: (v: string) => void
  cities: string[]
}) {
  const [query, setQuery] = useState('')
  const filtered = query.trim()
    ? cities.filter((c) => c.toLowerCase().includes(query.toLowerCase()))
    : cities

  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500 mb-3">
        Город / регион
      </p>

      {/* Search input */}
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Поиск города…"
          className="w-full pl-9 pr-4 py-2.5 rounded-xl border-2 border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-800 dark:text-gray-200 placeholder-gray-400 focus:outline-none focus:border-primary-400 transition-colors"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2"
          >
            <X className="w-4 h-4 text-gray-400" />
          </button>
        )}
      </div>

      {/* Scrollable list */}
      <div className="max-h-48 overflow-y-auto rounded-xl border-2 border-gray-100 dark:border-gray-800 divide-y divide-gray-100 dark:divide-gray-800">
        {/* All cities option */}
        <button
          onClick={() => onCity('all')}
          className={`w-full flex items-center justify-between px-4 py-3 text-sm font-medium transition-colors ${
            city === 'all'
              ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
              : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800'
          }`}
        >
          <span>Все города</span>
          {city === 'all' && <div className="w-2 h-2 rounded-full bg-primary-500" />}
        </button>

        {filtered.length === 0 ? (
          <div className="px-4 py-3 text-sm text-gray-400 text-center bg-white dark:bg-gray-900">
            Не найдено
          </div>
        ) : (
          filtered.map((c) => (
            <button
              key={c}
              onClick={() => onCity(c)}
              className={`w-full flex items-center justify-between px-4 py-3 text-sm font-medium transition-colors ${
                city === c
                  ? 'bg-primary-50 dark:bg-primary-900/30 text-primary-700 dark:text-primary-300'
                  : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-800'
              }`}
            >
              <span>{c}</span>
              {city === c && <div className="w-2 h-2 rounded-full bg-primary-500" />}
            </button>
          ))
        )}
      </div>
    </div>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

export function FilterPill({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-1.5 rounded-full text-sm font-medium border transition-all whitespace-nowrap ${
        active
          ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-500 text-primary-700 dark:text-primary-300'
          : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:border-gray-300 dark:hover:border-gray-500'
      }`}
    >
      {label}
    </button>
  )
}
