import type { WatchPreference } from '#shared/watch'

export interface UserProfile {
  id: string
  username: string
  role: string
  isActive: boolean
  canSubmit: boolean
  mustChangePassword: boolean
  dailyDownloadLimit: number
  activeTorrentLimit: number
  maxTorrentSizeGb: number
  privateTrackerLimit: number
  downloadsToday: number
  avatarUrl: string | null
  watchPreferredTarget: WatchPreference | null
}

export interface AvatarStyleOption {
  name: string
  label: string
  preview: string
}
