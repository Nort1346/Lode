# Configuration

## Environment Variables

### Required

| Variable | Description |
|----------|-------------|
| `NUXT_QBITTORRENT_URL` | qBittorrent WebUI URL (e.g. `http://localhost:8080`) |
| `NUXT_QBITTORRENT_API_KEY` | qBittorrent WebUI API key (Settings > Web UI > API Key) |
| `NUXT_APP_SECRET` | Session signing secret (32+ chars) |
| `NUXT_PROWLARR_URL` | Prowlarr base URL |
| `NUXT_PROWLARR_API_KEY` | Prowlarr API key |
| `NUXT_TRACKER_ENCRYPTION_KEY` | AES-256-GCM key for tracker passwords (64 hex chars) |

> `NUXT_SESSION_PASSWORD` was renamed to `NUXT_APP_SECRET` in `nuxt-auth-utils` 0.6. Existing deployments can keep the old variable as a deprecated fallback (the server entrypoint copies it to `NUXT_APP_SECRET` and logs a warning), but rename it to avoid the warning. Everyone is logged out once after the upgrade because the session cookie name and format changed.

### Optional - Paths

| Variable | Default | Description |
|----------|---------|-------------|
| `NUXT_SAVE_PATH_MOVIES` | `/data/Movies` | Library path for movies (required by config validation); qBittorrent's save path when no staging dir is set |
| `NUXT_SAVE_PATH_SERIES` | `/data/Series` | Library path for series (required by config validation); qBittorrent's save path when no staging dir is set |
| `NUXT_SAVE_PATH_GAMES` | (empty) | qBittorrent save path for games (optional) |
| `NUXT_SAVE_PATH_BOOKS` | (empty) | qBittorrent save path for books (optional) |
| `NUXT_SAVE_PATH_MUSIC` | (empty) | qBittorrent save path for music (optional) |
| `NUXT_DOWNLOAD_PATH_MOVIES` | (empty) | Optional qBittorrent staging dir for movies; when set, finished downloads are imported into `NUXT_SAVE_PATH_MOVIES`. Required to enable media organization |
| `NUXT_DOWNLOAD_PATH_SERIES` | (empty) | Optional qBittorrent staging dir for series; when set, finished downloads are imported into `NUXT_SAVE_PATH_SERIES`. Required to enable media organization |

`.env.example` suggests `/media/*` paths for all five categories. Categories without a configured path are hidden from the UI via `GET /api/categories`. Staging dirs are the exception: they are optional, but media organization cannot be enabled without at least one of them.

### Optional - Integrations

| Variable | Default | Description |
|----------|---------|-------------|
| `NUXT_TMDB_API_KEY` | Built-in shared key | TMDB API v3 key - Lode falls back to its built-in shared key when unset (Overseerr/Jellyseerr style) |
| `NUXT_REDIS_URL` | - | Redis connection URL (enables caching) |
| `NUXT_JELLYFIN_URL` | - | Jellyfin server URL |
| `NUXT_JELLYFIN_API_KEY` | - | Jellyfin API key |
| `NUXT_JELLYFIN_EXTERNAL_URL` | `NUXT_JELLYFIN_URL` | Browser-reachable Jellyfin URL used by Watch links |
| `NUXT_DISCORD_WEBHOOK_URL` | - | Discord webhook for download notifications |
| `NUXT_FLARESOLVERR_URL` | - | FlareSolverr URL for Cloudflare bypass |
| `NUXT_PUBLIC_VAPID_PUBLIC_KEY` | - | VAPID public key for Web Push API |
| `NUXT_VAPID_PRIVATE_KEY` | - | VAPID private key |
| `NUXT_VAPID_SUBJECT` | - | Contact email/URL for push service |

### Optional - Testing

| Variable | Default | Description |
|----------|---------|-------------|
| `NUXT_TMDB_BASE_URL` | `https://api.themoviedb.org/3` | TMDB-compatible API base URL; used by the Playwright suite to point at its local mock |
| `DB_DATA_DIR` | `.data` | SQLite data directory override; used by E2E to isolate its database |

The DB parity suite uses `LODE_PG_TEST_URL` (or `LODE_PG_TEST_USER` / `LODE_PG_TEST_PASSWORD` / `LODE_PG_TEST_HOST` in CI) to reach a throwaway PostgreSQL instance; it is not needed for normal runs.

### Optional - Disk Space

| Variable | Default | Description |
|----------|---------|-------------|
| `NUXT_DISKS` | - | Comma-separated mount paths for disk checks |
| `NUXT_MIN_FREE_SPACE_GB` | `7` | Minimum free GB required per disk |
| `NUXT_DISK_SPACE_CHECK_ENABLED` | `true` | Enable/disable disk space checks |
| `NUXT_MOUNT_SELF_RESTART` | `false` | Opt-in self-heal for bind-mounted disks: when a configured library/staging mount was healthy and then fails 3 consecutive probes, Lode exits so Docker (`restart: unless-stopped`) recreates it with fresh bind mounts. Only helps when the disk is bind-mounted into the container and the container is recreated to recover - a mount that recovers on its own is handled by the organize retry |

### Optional - Other

| Variable | Default | Description |
|----------|---------|-------------|
| `NUXT_TORRENT_SYNC_INTERVAL_MS` | `10000` | Background torrent sync interval (ms; not listed in `.env.example`). Keep it below 5 minutes - the server-side ETA re-anchors when polls are further apart and never warms up above that |
| `DB_DRIVER` | `sqlite` | Database driver: `sqlite` or `postgres` |
| `DATABASE_URL` | - | PostgreSQL connection URL (required when `DB_DRIVER=postgres`) |
| `POSTGRES_PASSWORD` | - | Postgres password (passed to the `postgres` service via compose `env_file`; required for the postgres setup) |
| `TZ` | `UTC` | Container timezone (forwarded to qBittorrent) |

## SETTINGS Constant

All settings keys are centralized in `server/types/settings.ts` as a typed constant:

```ts
export const SETTINGS = {
  JELLYFIN_SYNC_ENABLED: 'jellyfin_sync_enabled',
  JELLYFIN_DEFAULT_LIBRARY_ACCESS: 'jellyfin_default_library_access',
  JELLYFIN_DEFAULT_VIDEO_TRANSCODING: 'jellyfin_default_video_transcoding',
  JELLYFIN_DEFAULT_AUDIO_TRANSCODING: 'jellyfin_default_audio_transcoding',
  JELLYFIN_DEFAULT_REMUXING: 'jellyfin_default_remuxing',
  JELLYFIN_DEFAULT_LIVE_TV_ACCESS: 'jellyfin_default_live_tv_access',
  JELLYFIN_DEFAULT_LIVE_TV_MANAGEMENT: 'jellyfin_default_live_tv_management',
  JELLYFIN_DEFAULT_MAX_ACTIVE_SESSIONS: 'jellyfin_default_max_active_sessions',
  RANKING_CONFIG: 'ranking_config',
  BRUTE_FORCE_CONFIG: 'brute_force_config',
  PREP_COUNTDOWN_ENABLED: 'prep_countdown_enabled',
  PREP_DELAY_SECONDS: 'prep_delay_seconds',
  QBIT_AUTO_REMOVE_COMPLETED: 'qbit_auto_remove_completed',
  QBIT_SEEDING_ENABLED: 'qbit_seeding_enabled',
  DISK_CHECK_ENABLED: 'disk_check_enabled',
  DISK_MIN_FREE_GB: 'disk_min_free_gb',
  DISCORD_MENTIONS_ENABLED: 'discord_mentions_enabled',
  DISCORD_LOCALE: 'discord_locale',
  USER_DEFAULT_DAILY_DOWNLOAD_LIMIT: 'user_default_daily_download_limit',
  USER_DEFAULT_ACTIVE_TORRENT_LIMIT: 'user_default_active_torrent_limit',
  USER_DEFAULT_MAX_TORRENT_SIZE_GB: 'user_default_max_torrent_size_gb',
  USER_DEFAULT_PRIVATE_TRACKER_LIMIT: 'user_default_private_tracker_limit',
  USER_DEFAULT_MAX_SESSIONS: 'user_default_max_sessions',
  USER_DEFAULT_CAN_SUBMIT: 'user_default_can_submit',
  MEDIA_MANAGE_ENABLED: 'media_manage_enabled',
  MEDIA_IMPORT_MODE: 'media_import_mode',
  MEDIA_IMPORT_EXTRA_FILES: 'media_import_extra_files',
  MEDIA_EXTRA_FILE_EXTENSIONS: 'media_extra_file_extensions',
  MEDIA_CLEANUP_STAGING: 'media_cleanup_staging'
} as const

export type SettingKey = (typeof SETTINGS)[keyof typeof SETTINGS]
```

The `getSetting()`, `putSetting()`, and `deleteSetting()` functions in `server/utils/settings.ts` accept `SettingKey` type - using an invalid key is a TypeScript compile error.

## Runtime Settings (Admin Panel)

Some settings are stored in the `settings` DB table and can be changed at runtime without restart:

| Setting | Default | Description |
|---------|---------|-------------|
| `disk_check_enabled` | `true` | Enable/disable disk space checks |
| `disk_min_free_gb` | `7` | Minimum free GB per disk |
| `prep_countdown_enabled` | `false` | Show a wait bar for completed downloads |
| `prep_delay_seconds` | `30` | Fixed wait after the import settles, before the ready notification (0-1200 s, 30 s step) |
| `qbit_auto_remove_completed` | `false` | Mark a download as completed when its torrent disappears from qBittorrent at ≥90% progress (for setups that auto-remove finished torrents) |
| `qbit_seeding_enabled` | `true` | When disabled, torrents get per-torrent share limits (ratio 0, seeding time 0) so they stop sharing immediately after completion. Turning it off also applies the limits to torrents already tracked by Lode. Only affects torrents tracked by Lode, never global qBittorrent preferences |
| `discord_locale` | `en` | Discord webhook language (`pl`, `en`, `de`, `fr`, `es`, `pt-BR`) |
| `discord_mentions_enabled` | `true` | Enable user mentions in Discord notifications |
| `jellyfin_sync_enabled` | `false` | Enable Jellyfin user sync |
| `user_default_daily_download_limit` | `5` | Default daily download limit for new users |
| `user_default_active_torrent_limit` | `3` | Default active torrent limit for new users |
| `user_default_max_torrent_size_gb` | `20` | Default max torrent size (GB) for new users |
| `user_default_private_tracker_limit` | `5` | Default daily private tracker limit for new users |
| `user_default_max_sessions` | `0` | Default max concurrent sessions for new users (0 = unlimited) |
| `user_default_can_submit` | `false` | Default torrent submission permission for new users |
| `media_manage_enabled` | `false` | Enables *arr-style staging import. Cannot be turned on unless `NUXT_DOWNLOAD_PATH_MOVIES` or `NUXT_DOWNLOAD_PATH_SERIES` is set |
| `media_import_mode` | `hardlink` | `hardlink`, `copy`, or `move`; hardlink falls back to copy on `EXDEV` |
| `media_import_extra_files` | `false` | Import subtitle/sidecar files from anywhere in the release |
| `media_extra_file_extensions` | `srt, sub, ass, ssa, vtt, nfo` | Comma-separated allow-list (max 20) |
| `media_cleanup_staging` | `false` | With `move`, remove staging leftovers after a fully successful import |

## Zod Validation

Config is validated at startup using Zod schemas (`server/utils/config-schema.ts`). Invalid config causes the server to exit with a descriptive error message.

`PUT /api/admin/media-config` additionally validates body types at runtime (`enabled` / `cleanupStaging` must be booleans; JSON strings are rejected with 400) and refuses to enable organization when no staging path is configured.

## Docker Environment

For Docker deployments, set environment variables in `.env` or the base compose file (`docker-compose.yml` plus the per-service overlays you need). The entrypoint script runs migrations automatically before starting the application.
