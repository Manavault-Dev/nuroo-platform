'use client'

export const PAGE_SIZE = 20

export const VIEW_KEY = 'nuroo:b2b:news-view'

export type View = 'grid' | 'list'

/** The feed parents see now, or the archive (old posts and the ones put away by hand). */
export type Section = 'feed' | 'archive'
