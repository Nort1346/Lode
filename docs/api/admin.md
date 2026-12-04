# Admin API

All admin endpoints require admin role authentication.

## Users

### List Users
```
GET /api/admin/users
```

Returns all users with Jellyfin sync info and settings.

### Create User
```
POST /api/admin/users
```

### Body
```json
{
  "username": "string",
  "password": "string",
  "role": "user",
  "dailyDownloadLimit": 5,
  "activeTorrentLimit": 3,
  "maxTorrentSizeGb": 20,
  "privateTrackerLimit": 5,
  "canSubmit": false,
  "maxSessions": 0,
  "discordId": null,
  "expiresAt": null,
  "jellyfinLibraryAccess": "all",
  "jellyfinEnableVideoTranscoding": true,
  "jellyfinEnableAudioTranscoding": true,
  "jellyfinEnableRemuxing": true,
  "jellyfinEnableLiveTvAccess": true,
  "jellyfinEnableLiveTvManagement": false,
  "jellyfinMaxActiveSessions": 0
}
```

### Update User
```
PUT /api/admin/users/[id]
```

Partial update - only send fields to change.

### Delete User
```
DELETE /api/admin/users/[id]
```

Cannot delete admin users. Jellyfin delete must succeed before local delete. All active sessions for the deleted user are also removed.

### Force Sync User
```
POST /api/admin/users/[id]/sync
```

Re-syncs the user with Jellyfin: updates the existing Jellyfin user, or creates one with a generated temporary password (returned in the response) when no mapping exists. The avatar is re-synced when present.

### Response
```json
{ "success": true, "action": "created", "tempPassword": "Ab12..." }
```

---

## Admin Defaults

Default limits applied to new users.

### Get Defaults
```
GET /api/admin/defaults
```

### Response
```json
{
  "dailyDownloadLimit": 5,
  "activeTorrentLimit": 3,
  "maxTorrentSizeGb": 20,
  "privateTrackerLimit": 5,
  "maxSessions": 0,
  "canSubmit": false
}
```

### Update Defaults
```
PUT /api/admin/defaults
```

### Body
All fields are optional - only provided fields are updated. Values are clamped to `>= 0`.

```json
{
  "dailyDownloadLimit": 5,
  "activeTorrentLimit": 3,
  "maxTorrentSizeGb": 20,
  "privateTrackerLimit": 5,
  "maxSessions": 0,
  "canSubmit": true
}
```

---

## Sessions

### List All Sessions
```
GET /api/admin/sessions
```

### Delete Session
```
DELETE /api/admin/sessions/[id]
```

### Delete All User Sessions
```
POST /api/admin/sessions/delete-all
```

### Body
```json
{ "userId": "uuid" }
```

---

## Trackers

### List Trackers
```
GET /api/admin/trackers
```

Passwords masked as `***`.

### Create Tracker
```
POST /api/admin/trackers
```

### Body
```json
{
  "indexerName": "TrackerName",
  "trackerType": "guid",
  "cookie": "session_cookie_value",
  "loginUrl": "https://...",
  "loginUsername": "user",
  "loginPassword": "pass"
}
```

Provide either `cookie` OR `loginUrl + loginUsername + loginPassword`.

### Update Tracker
```
PUT /api/admin/trackers/[id]
```

### Delete Tracker
```
DELETE /api/admin/trackers/[id]
```

### Test Login
```
POST /api/admin/trackers/test-login
```

### Body
```json
{
  "loginUrl": "https://...",
  "loginUsername": "user",
  "loginPassword": "pass"
}
```

The route is fixed (no path parameters) - credentials must always be provided in the body.

---

## Indexers (Prowlarr)

All routes proxy the connected Prowlarr `/api/v1/indexer*` API and require an admin session. Prowlarr must be configured with `NUXT_PROWLARR_URL` and `NUXT_PROWLARR_API_KEY`.

### List Indexers
```
GET /api/admin/indexers
```

Returns indexers with Prowlarr stats, background-disabled status and the matching Lode tracker entry.

### Create Indexer
```
POST /api/admin/indexers
```

### Body
```json
{
  "indexer": {
    "name": "MyIndexer",
    "enable": true,
    "priority": 25,
    "appProfileId": 1,
    "tags": [],
    "definitionName": "myindexer",
    "implementation": "Cardigann",
    "implementationName": "Cardigann",
    "configContract": "CardigannSettings",
    "protocol": "torrent",
    "privacy": "private",
    "fields": [{ "name": "baseUrl", "value": "https://tracker.example/" }]
  },
  "tracker": {
    "enabled": true,
    "trackerType": "guid",
    "cookie": "session_cookie_value"
  }
}
```

`tracker` is optional and only used for non-public indexers. Provide either `cookie` or `loginUrl + loginUsername + loginPassword`.

### Get Indexer
```
GET /api/admin/indexers/[id]
```

### Update Indexer
```
PUT /api/admin/indexers/[id]
```

Same body as create. The server merges the payload with the existing Prowlarr resource, so omitted hidden fields are preserved.

### Quick Update
```
PATCH /api/admin/indexers/[id]
```

### Body
```json
{ "enable": true, "priority": 10, "appProfileId": 1 }
```

### Delete Indexer
```
DELETE /api/admin/indexers/[id]
```

The matching tracker entry is kept and reported as `trackerStillLinked`.

### Bulk Update
```
PUT /api/admin/indexers/bulk
```

### Body
```json
{ "ids": [1, 2], "enable": false }
```

### Bulk Delete
```
DELETE /api/admin/indexers/bulk
```

### Body
```json
{ "ids": [1, 2] }
```

### Schema Catalog
```
GET /api/admin/indexers/schema?q=&privacy=&protocol=&page=1&limit=24
```

The full Prowlarr schema is cached in memory for five minutes and filtered/paginated server-side.

### Schema Definition
```
GET /api/admin/indexers/schema/[name]
```

Returns the full definition including fields and base URL options.

### Metadata
```
GET /api/admin/indexers/meta
```

Returns app profiles, tags and the Prowlarr version.

### Test Indexer
```
POST /api/admin/indexers/test
```

### Body
```json
{ "id": 1 }
```

or

```json
{ "indexer": { "...": "same shape as create" } }
```

### Test All
```
POST /api/admin/indexers/test-all
```

Returns `{ "results": [{ "id": 1, "isValid": true, "validationFailures": [] }] }`.

### CAPTCHA
```
POST /api/admin/indexers/captcha
```

Body is the same as the test route. Returns `{ "captchaRequest": { "type": "image", "contentType": "image/png", "imageData": "..." } }`.

---

## Brute Force

### Get Config
```
GET /api/admin/brute-force/config
```

### Update Config
```
PUT /api/admin/brute-force/config
```

### Body
```json
{
  "maxAttemptsPerIp": 5,
  "ipBlockDurationMinutes": 60,
  "windowMinutes": 15
}
```

Defaults when no config is stored: `maxAttemptsPerIp: 5`, `ipBlockDurationMinutes: 60`, `windowMinutes: 15`.

### Get Stats
```
GET /api/admin/brute-force/stats
```

### Response
```json
{
  "stats": {
    "blockedIpsCount": 3,
    "recentAttempts24h": 150,
    "recentFailed24h": 12,
    "recentSuccess24h": 138
  }
}
```

### List Blocked IPs
```
GET /api/admin/brute-force/blocked-ips
```

### Unblock IP
```
DELETE /api/admin/brute-force/blocked-ips
```

### Body
```json
{ "ip": "192.168.1.100" }
```

---

## Ranking

### Get Config
```
GET /api/admin/ranking/config
```

### Update Config
```
PUT /api/admin/ranking/config
```

### Body
Full `RankingConfig` object (see [Ranking System](../features/ranking-system.md)).

### Reset Config
```
POST /api/admin/ranking/config/reset
```

---

## Jellyfin

### Get Presets
```
GET /api/admin/jellyfin/presets
```

### Update Presets
```
PUT /api/admin/jellyfin/presets
```

### Body
```json
{
  "syncEnabled": true,
  "libraryAccess": "all",
  "videoTranscoding": true,
  "audioTranscoding": true,
  "remuxing": true,
  "liveTvAccess": true,
  "liveTvManagement": false,
  "maxActiveSessions": 0
}
```

### Upload Avatar
```
POST /api/admin/jellyfin/avatar
```

Multipart form: `userId` (text) + `avatar` (image file).

### Delete Avatar
```
DELETE /api/admin/jellyfin/avatar
```

### Body
```json
{ "userId": "uuid" }
```

### Jellyfin Status
```
GET /api/admin/jellyfin/status
```

Jellyfin-only health check (cheap - no other service calls). See [Admin Features](../features/admin-features.md#system-status) for the check semantics.

---

## Discord

### Get Locale
```
GET /api/admin/discord-locale
```

### Set Locale
```
PUT /api/admin/discord-locale
```

### Body
```json
{ "locale": "pl" }
```

### Get Mentions
```
GET /api/admin/discord-mentions
```

### Toggle Mentions
```
PUT /api/admin/discord-mentions
```

### Body
```json
{ "enabled": true }
```

---

## Sync

### Get Providers
```
GET /api/admin/sync/providers
```

### Get Libraries
```
GET /api/admin/sync/libraries
```

---

## Settings

### Get Settings
```
GET /api/admin/settings
```

### System Status
```
GET /api/admin/system-status
```

Returns health checks for qBittorrent, Prowlarr, Jellyfin, Redis, Discord, FlareSolverr.

### Disk Status
```
GET /api/admin/disk-status
```

### Update Disk Config
```
PUT /api/admin/disk-status
```

### Body
```json
{
  "minFreeSpaceGb": 7,
  "checkEnabled": true
}
```

### Prep Config
```
GET /api/admin/prep-config
```

### Update Prep Config
```
PUT /api/admin/prep-config
```

### Body
```json
{
  "enabled": true,
  "delaySeconds": 30
}
```

### qBittorrent Config
```
GET /api/admin/qbit-config
```

### Response
```json
{ "autoRemoveCompleted": false, "seedingEnabled": true }
```

- `autoRemoveCompleted` - treat a torrent as completed when it disappears from qBittorrent at ≥90% progress
- `seedingEnabled` - when `false`, tracked torrents get per-torrent share limits (ratio 0, seeding time 0). Setting it to `false` via PUT also applies the limits to torrents already tracked by Lode; global qBittorrent preferences are never changed

### Update qBittorrent Config
```
PUT /api/admin/qbit-config
```

### Body
Both fields are optional - only provided fields are updated.

```json
{ "autoRemoveCompleted": true, "seedingEnabled": false }
```

---

## Media Organization

### Get Media Config
```
GET /api/admin/media-config
```

### Response
```json
{
  "enabled": false,
  "importMode": "hardlink",
  "importExtraFiles": false,
  "extraFileExtensions": "srt, sub, ass, ssa, vtt, nfo",
  "cleanupStaging": false,
  "staging": { "movies": true, "series": true }
}
```

`staging` reports whether NUXT_DOWNLOAD_PATH_MOVIES / NUXT_DOWNLOAD_PATH_SERIES are configured.

### Update Media Config
```
PUT /api/admin/media-config
```

### Body
All fields are optional.

```json
{
  "enabled": true,
  "importMode": "copy",
  "importExtraFiles": true,
  "extraFileExtensions": "srt,eng,ass",
  "cleanupStaging": false
}
```

Errors: 400 when `enabled` is not a boolean, `cleanupStaging` is not a boolean, the import mode is invalid, no allowed extensions were parsed, or `enabled: true` without any staging path. Logs an activity entry `media_config_update`.

---

## Logs

### Activity Logs
```
GET /api/admin/logs?page=1&limit=50&action=login&userId=uuid
```

### Live Log Stream
```
GET /api/admin/logs-stream
```

SSE endpoint. Sends backfill of recent logs, then streams new logs in real-time.
