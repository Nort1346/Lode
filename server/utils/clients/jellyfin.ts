import type { ServiceStatus } from '#server/types/admin'
import type { MediaServerItemDto } from '#server/types/media-library'
import { createLogger } from '#server/utils/logger'
import { normalizeUrl } from '#server/utils/url'

const log = createLogger('Jellyfin')
const JELLYFIN_AUTH_HEADER_PREFIX = 'MediaBrowser Token'
const LIBRARY_ITEMS_CACHE_TTL = 60 * 1000
const LIBRARY_PAGE_SIZE = 500
// Stops a misbehaving server from keeping the paging loop alive forever.
const LIBRARY_MAX_PAGES = 40
const LIBRARY_REQUEST_TIMEOUT_MS = 15_000
const IMAGE_REQUEST_TIMEOUT_MS = 10_000

export class JellyfinClient {
  private baseUrl: string
  private apiKey: string
  private libraryItems: MediaServerItemDto[] | null = null
  private libraryItemsTs = 0
  private libraryItemsPromise: Promise<MediaServerItemDto[]> | null = null

  constructor(baseUrl: string, apiKey: string) {
    this.baseUrl = normalizeUrl(baseUrl)
    this.apiKey = apiKey
  }

  private getAuthHeaders(): Record<string, string> {
    return {
      Authorization: `${JELLYFIN_AUTH_HEADER_PREFIX}="${this.apiKey}"`
    }
  }

  private async request(path: string, options: RequestInit = {}) {
    const url = `${this.baseUrl}${path}`

    const response = await fetch(url, {
      ...options,
      headers: {
        ...this.getAuthHeaders(),
        'Content-Type': 'application/json',
        ...(options.headers as Record<string, string>)
      }
    })

    if (!response.ok && response.status !== 204) {
      const text = await response.text().catch(() => '')
      throw new Error(`Jellyfin API error ${response.status}: ${text}`)
    }

    return response
  }

  // ===== Library =====

  async notifyMediaUpdated(paths: string[]) {
    const updates = paths.map((path) => ({
      Path: path,
      UpdateType: 'scan'
    }))

    await this.request('/Library/Media/Updated', {
      method: 'POST',
      body: JSON.stringify({ Updates: updates })
    })
  }

  async refreshLibrary() {
    await this.request('/Library/Refresh', {
      method: 'POST'
    })
    this.invalidateLibraryCache()
  }

  async getLibraries(): Promise<Array<{ Id: string; Name: string; CollectionType: string; Path: string }>> {
    const res = await this.request('/Library/MediaFolders')
    const data = (await res.json()) as {
      Items: Array<{
        Id: string
        Name: string
        CollectionType: string
        Locations: string[]
      }>
    }
    return data.Items.map((item) => ({
      Id: item.Id,
      Name: item.Name,
      CollectionType: item.CollectionType,
      Path: item.Locations?.[0] ?? ''
    }))
  }

  async getLibraryItems(force = false): Promise<MediaServerItemDto[]> {
    const now = Date.now()
    if (!force && this.libraryItems !== null && now - this.libraryItemsTs < LIBRARY_ITEMS_CACHE_TTL) {
      return this.libraryItems
    }
    if (this.libraryItemsPromise !== null) return this.libraryItemsPromise

    this.libraryItemsPromise = this.fetchLibraryItems()
    try {
      const items = await this.libraryItemsPromise
      this.libraryItems = items
      this.libraryItemsTs = Date.now()
      return items
    } finally {
      this.libraryItemsPromise = null
    }
  }

  private async fetchLibraryItems(): Promise<MediaServerItemDto[]> {
    const items: MediaServerItemDto[] = []
    const fields = [
      'ProviderIds',
      'OriginalTitle',
      'Overview',
      'ProductionYear',
      'PremiereDate',
      'CommunityRating',
      'OfficialRating',
      'RunTimeTicks',
      'Genres',
      'DateCreated',
      'RecursiveItemCount',
      'ChildCount'
    ].join(',')

    for (const itemType of ['Movie', 'Series']) {
      for (let page = 0; page < LIBRARY_MAX_PAGES; page += 1) {
        const params = new URLSearchParams({
          includeItemTypes: itemType,
          recursive: 'true',
          fields,
          limit: String(LIBRARY_PAGE_SIZE),
          startIndex: String(page * LIBRARY_PAGE_SIZE),
          enableTotalRecordCount: 'false',
          imageTypeLimit: '1',
          enableImageTypes: 'Primary,Backdrop',
          sortBy: 'SortName',
          sortOrder: 'Ascending'
        })
        const res = await this.request(`/Items?${params.toString()}`, {
          signal: AbortSignal.timeout(LIBRARY_REQUEST_TIMEOUT_MS)
        })
        const data = (await res.json()) as { Items?: MediaServerItemDto[] }
        const batch = data.Items ?? []
        items.push(...batch)
        if (batch.length < LIBRARY_PAGE_SIZE) break
      }
    }

    return items
  }

  async getItemImage(
    itemId: string,
    type: 'Primary' | 'Backdrop',
    index: number,
    maxWidth: number
  ): Promise<{ data: Buffer; contentType: string } | null> {
    const params = new URLSearchParams({ maxWidth: String(maxWidth), quality: '90' })
    const url = `${this.baseUrl}/Items/${encodeURIComponent(itemId)}/Images/${type}/${index}?${params.toString()}`
    const response = await fetch(url, {
      headers: this.getAuthHeaders(),
      signal: AbortSignal.timeout(IMAGE_REQUEST_TIMEOUT_MS)
    })
    if (!response.ok) return null

    const contentType = response.headers.get('content-type') ?? 'image/jpeg'
    const arrayBuffer = await response.arrayBuffer()
    return { data: Buffer.from(arrayBuffer), contentType }
  }

  // Shares the cached, paginated library listing with the Library page so
  // browse badges and Watch links never need a second set of /Items requests.
  private async fetchLibraryIndex(): Promise<{
    tmdbIds: Set<number>
    itemIds: Map<number, string>
    mediaTypes: Map<number, 'movie' | 'tv'>
  }> {
    const items = await this.getLibraryItems()
    const tmdbIds = new Set<number>()
    const itemIds = new Map<number, string>()
    const mediaTypes = new Map<number, 'movie' | 'tv'>()
    for (const item of items) {
      const tmdbStr = item.ProviderIds?.Tmdb
      if (tmdbStr !== undefined && tmdbStr !== null && tmdbStr.length > 0) {
        const id = Number(tmdbStr)
        if (Number.isInteger(id) && id > 0) {
          tmdbIds.add(id)
          itemIds.set(id, item.Id)
          if (item.Type === 'Movie' || item.Type === 'Series') {
            mediaTypes.set(id, item.Type === 'Series' ? 'tv' : 'movie')
          }
        }
      }
    }
    return { tmdbIds, itemIds, mediaTypes }
  }

  async isItemInLibrary(tmdbId: number): Promise<boolean> {
    try {
      const index = await this.fetchLibraryIndex()
      return index.tmdbIds.has(tmdbId)
    } catch {
      return false
    }
  }

  async getItemIdByTmdbId(tmdbId: number): Promise<string | null> {
    try {
      const index = await this.fetchLibraryIndex()
      return index.itemIds.get(tmdbId) ?? null
    } catch {
      return null
    }
  }

  async getWatchItemByTmdbId(tmdbId: number): Promise<{ itemId: string; mediaType: 'movie' | 'tv' } | null> {
    try {
      const index = await this.fetchLibraryIndex()
      const itemId = index.itemIds.get(tmdbId)
      const mediaType = index.mediaTypes.get(tmdbId)
      if (itemId === undefined || mediaType === undefined) return null
      return { itemId, mediaType }
    } catch {
      return null
    }
  }

  async getServerId(): Promise<string | null> {
    const res = await this.request('/System/Info')
    const data = (await res.json()) as { Id?: string }
    return data.Id ?? null
  }

  invalidateLibraryCache() {
    this.libraryItems = null
    this.libraryItemsTs = 0
    this.libraryItemsPromise = null
  }

  // ===== User Management =====

  async getUsers(): Promise<Array<{ Id: string; Name: string }>> {
    const res = await this.request('/Users')
    return (await res.json()) as Array<{ Id: string; Name: string }>
  }

  async getUserByName(name: string): Promise<{ Id: string; Name: string } | null> {
    const users = await this.getUsers()
    return users.find((u) => u.Name.toLowerCase() === name.toLowerCase()) ?? null
  }

  async createUser(name: string, password: string): Promise<{ Id: string; Name: string }> {
    const res = await this.request('/Users/New', {
      method: 'POST',
      body: JSON.stringify({ Name: name, Password: password })
    })
    return (await res.json()) as { Id: string; Name: string }
  }

  async updateUser(userId: string, data: { Name: string }): Promise<void> {
    await this.request(`/Users?userId=${userId}`, {
      method: 'POST',
      body: JSON.stringify(data)
    })
  }

  async deleteUser(userId: string): Promise<void> {
    await this.request(`/Users/${userId}`, { method: 'DELETE' })
  }

  async disableUser(userId: string): Promise<void> {
    const user = await this.getUser(userId)
    const policy = (user.Policy ?? {}) as Record<string, unknown>
    await this.updateUserPolicy(userId, { ...policy, IsDisabled: true })
  }

  async enableUser(userId: string): Promise<void> {
    const user = await this.getUser(userId)
    const policy = (user.Policy ?? {}) as Record<string, unknown>
    await this.updateUserPolicy(userId, { ...policy, IsDisabled: false })
  }

  async getUser(userId: string): Promise<Record<string, unknown>> {
    const res = await this.request(`/Users/${userId}`)
    return (await res.json()) as Record<string, unknown>
  }

  async updateUserPolicy(userId: string, policy: Record<string, unknown>): Promise<void> {
    await this.request(`/Users/${userId}/Policy`, {
      method: 'POST',
      body: JSON.stringify(policy)
    })
  }

  async updateUserPassword(userId: string, newPassword: string): Promise<void> {
    await this.request(`/Users/Password?userId=${userId}`, {
      method: 'POST',
      body: JSON.stringify({
        CurrentPw: '',
        NewPw: newPassword,
        ResetPassword: false
      })
    })
  }

  // ===== User Image =====

  async setUserImage(userId: string, imageBuffer: Buffer, contentType: string): Promise<void> {
    const base64 = imageBuffer.toString('base64')
    await this.request(`/UserImage?userId=${userId}`, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: base64
    })
  }

  async deleteUserImage(userId: string): Promise<void> {
    await this.request(`/UserImage?userId=${userId}`, { method: 'DELETE' })
  }

  async getUserImage(userId: string): Promise<Buffer | null> {
    try {
      const url = `${this.baseUrl}/Users/${userId}/Images/Primary`
      const response = await fetch(url, {
        headers: this.getAuthHeaders()
      })
      if (!response.ok) return null
      const arrayBuffer = await response.arrayBuffer()
      return Buffer.from(arrayBuffer)
    } catch {
      return null
    }
  }
}

let _client: JellyfinClient | null = null
let _lastUrl = ''
let _lastKey = ''

export function useJellyfin(): JellyfinClient | null {
  const config = useRuntimeConfig()
  const url = config.jellyfinUrl as string
  const key = config.jellyfinApiKey as string

  if (!url || !key) return null

  if (_client && (url !== _lastUrl || key !== _lastKey)) {
    _client = null
  }

  if (!_client) {
    _client = new JellyfinClient(url, key)
    _lastUrl = url
    _lastKey = key
  }

  return _client
}

export async function checkJellyfinStatus(): Promise<ServiceStatus> {
  const config = useRuntimeConfig()
  const url = config.jellyfinUrl as string
  const apiKey = (config.jellyfinApiKey as string) || ''
  if (!url || !apiKey) {
    return { name: 'Jellyfin', configured: false, status: 'not_configured' }
  }

  const start = Date.now()
  try {
    // System/Info requires the API key and verifies it; the response body
    // carries the server version. Uses the supported MediaBrowser auth header
    // (X-Emby-Token is deprecated upstream).
    const res = await fetch(`${normalizeUrl(url)}/System/Info`, {
      headers: { Authorization: `${JELLYFIN_AUTH_HEADER_PREFIX}="${apiKey}"` },
      signal: AbortSignal.timeout(5000)
    })
    if (res.status === 401 || res.status === 403) {
      return {
        name: 'Jellyfin',
        configured: true,
        status: 'invalid',
        latencyMs: Date.now() - start,
        details: 'API key rejected'
      }
    }
    if (!res.ok) {
      const raw = await res.text().catch(() => '')
      log.error(`Jellyfin status check failed with HTTP ${res.status}${raw ? `: ${raw}` : ''}`)
      return {
        name: 'Jellyfin',
        configured: true,
        status: 'error',
        latencyMs: Date.now() - start,
        details: `HTTP ${res.status}`
      }
    }
    let data: { Version?: string }
    try {
      data = (await res.json()) as { Version?: string }
    } catch {
      log.error('Jellyfin status check returned an unreadable response body')
      return {
        name: 'Jellyfin',
        configured: true,
        status: 'error',
        latencyMs: Date.now() - start,
        details: 'Malformed response'
      }
    }
    return {
      name: 'Jellyfin',
      configured: true,
      status: 'up',
      latencyMs: Date.now() - start,
      details: data.Version ?? undefined
    }
  } catch {
    return {
      name: 'Jellyfin',
      configured: true,
      status: 'down',
      latencyMs: Date.now() - start
    }
  }
}
