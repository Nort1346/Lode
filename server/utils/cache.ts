import Redis from 'ioredis'

let _redis: Redis | null = null
let _available = false

function getRedis(): Redis | null {
  const config = useRuntimeConfig()
  const url = config.redisUrl as string | undefined

  if (url === undefined || url === '') return null

  if (_redis === null) {
    try {
      _redis = new Redis(url, {
        maxRetriesPerRequest: 1,
        connectTimeout: 2000,
        lazyConnect: true,
        enableOfflineQueue: false
      })

      _redis.on('connect', () => {
        _available = true
      })

      _redis.on('error', () => {
        _available = false
      })

      _redis.connect().catch(() => {
        _available = false
      })
    } catch {
      _available = false
      return null
    }
  }

  return _available ? _redis : null
}

// In-memory fallback: without a reachable Redis, cacheGet/Set used to be
// silent no-ops, so every request hit TMDB again. The fallback keeps the
// same TTL semantics per process, which is enough to absorb repeat views
// and protect against TMDB rate limits when Redis is unavailable.
const MEMORY_CACHE_LIMIT = 2000
const memoryCache = new Map<string, { serialized: string; expiresAt: number }>()

function memoryGet(key: string): string | null {
  const entry = memoryCache.get(key)
  if (!entry) return null
  if (Date.now() >= entry.expiresAt) {
    memoryCache.delete(key)
    return null
  }
  return entry.serialized
}

function memorySet(key: string, value: unknown, ttlSeconds: number): void {
  if (memoryCache.size >= MEMORY_CACHE_LIMIT) {
    for (const [k, entry] of memoryCache) {
      if (Date.now() >= entry.expiresAt) memoryCache.delete(k)
    }
    if (memoryCache.size >= MEMORY_CACHE_LIMIT) memoryCache.clear()
  }
  memoryCache.set(key, { serialized: JSON.stringify(value), expiresAt: Date.now() + ttlSeconds * 1000 })
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const redis = getRedis()
  if (redis !== null) {
    try {
      const data = await redis.get(key)
      if (data !== null) {
        try {
          return JSON.parse(data) as T
        } catch {
          // Corrupt entry: fall through to the in-memory copy.
        }
      }
    } catch {
      // Redis read failed: fall through to the in-memory copy.
    }
  }

  const memoryData = memoryGet(key)
  if (memoryData === null) return null
  try {
    return JSON.parse(memoryData) as T
  } catch {
    return null
  }
}

export async function cacheSet(key: string, value: unknown, ttlSeconds: number): Promise<void> {
  const redis = getRedis()
  if (redis !== null) {
    try {
      await redis.set(key, JSON.stringify(value), 'EX', ttlSeconds)
      return
    } catch {
      // Fall through to the in-memory copy.
    }
  }
  memorySet(key, value, ttlSeconds)
}

export const CACHE_TTL = {
  TMDB_SEARCH: 86400, // 24 hours
  TMDB_DETAILS: 604800, // 7 days
  TMDB_LIBRARY_ARTWORK: 2592000, // 30 days - posters rarely change
  PROWLARR_RESULTS: 1800, // 30 minutes
  TMDB_POPULAR: 21600, // 6 hours
  TMDB_GENRE: 21600 // 6 hours
} as const
