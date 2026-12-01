'use client'

import { contentManagementStyles as s } from '../ContentManagement.styles'
import type { ContentCtx } from './useContentManagement'

export function ContentTabs({ ctx }: { ctx: ContentCtx }) {
  const { activeTab, setActiveTab, setSelectedTask, tabs } = ctx

  return (
    <>
      {/* Tabs */}
      <div className={s.tabsWrap}>
        <nav className={s.tabsNav}>
          {tabs.map((tab) => {
            const Icon = tab.icon
            const isActive = activeTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id)
                  setSelectedTask(null)
                }}
                className={s.tabButton(isActive)}
              >
                <Icon className="w-5 h-5" />
                <span>{tab.label}</span>
                <span className={s.tabCount(isActive)}>{tab.count}</span>
              </button>
            )
          })}
        </nav>
      </div>
    </>
  )
}
