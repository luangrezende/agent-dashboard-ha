# Collector reference

See the [English](../README.md) or [Portuguese](../README.pt-BR.md) installation guide for dashboard setup.

## Manual setup

Use the same OS account that runs your coding tools. Create a data directory outside the checkout, readable only by that user. On Windows the default is `%LOCALAPPDATA%\claude-code-ha`. On other systems it is `~/.claude-code-ha`.

Create `config.json` there using your own server address, webhook ID and computer label.

```json
{
  "haUrl": "http://homeassistant.local:8123",
  "webhookId": "REPLACE_WITH_THE_VALUE_FROM_SECRETS_YAML",
  "label": "Desktop",
  "claudeContextWindow": 1000000
}
```

Run `node src/collector.mjs --once` to check a report, then `node src/collector.mjs` to keep it running. The process watches files, reconciles every 30 seconds and resends every minute. The local lock uses TCP port 47900. Use one long-running collector per computer.

| Environment variable | Config key | Default |
| --- | --- | --- |
| `CLAUDE_CODE_HA_HOME` | — | Data directory above |
| `CLAUDE_CODE_HA_URL` | `haUrl` | `http://homeassistant.local:8123` |
| `CLAUDE_CODE_HA_WEBHOOK_ID` | `webhookId` | Required |
| `CLAUDE_CODE_HA_LABEL` | `label` | Host name truncated to 30 characters |
| `CLAUDE_CONFIG_DIR` | — | `~/.claude` |
| `CODEX_HOME` | — | `~/.codex` |
| — | `claudeContextWindow` | 1,000,000 tokens. Set to your actual window size or 0 to hide the bar. |

Environment variables override the file. A Windows task may have a different environment from your shell. Use the default data directory or set overrides for the account that runs the task. Use a trusted LAN or HTTPS. Anyone who has the webhook ID and can reach the webhook can submit activity.

## Quota sources

**Claude Code.** The [status line helper](../scripts/statusline.mjs) consumes JSON on standard input. It saves only recognized quota fields to `limits.json`. To preserve an existing status line, read stdin once, send it to the helper with stdout discarded, then pass the same JSON to the original command. This Bash wrapper preserves the existing script's output.

```sh
#!/bin/sh
input=$(cat)
printf '%s' "$input" | node "$HOME/tools/agent-dashboard-ha/scripts/statusline.mjs" >/dev/null
printf '%s' "$input" | "$HOME/.claude/my-existing-statusline.sh"
```

Customize both paths. Never echo raw input to a log. The [Claude Code status line](https://code.claude.com/docs/en/statusline) can supply `five_hour` and `seven_day`. The helper also recognizes an optional `seven_day_fable` field from a custom source. A family percentage cannot be derived from account-wide usage.

A local adapter can write `limits.json` directly. Use an ISO timestamp for `updatedAt` and each `resets_at`. These sample values show the format.

```json
{
  "updatedAt": "2026-01-14T16:25:00Z",
  "limits": [
    {"minutes":10080,"pct":34,"resets_at":"2026-01-17T09:25:00Z"},
    {"minutes":10080,"family":"Fable","pct":17,"resets_at":"2026-01-17T09:25:00Z"}
  ]
}
```

**Codex.** The collector reads `rollout-*.jsonl` under `$CODEX_HOME/sessions/YYYY/MM/DD/`. It gets model and effort from `turn_context` and uses `token_count` for quotas and context. It counts output once per `token_usage_record` response ID. For older logs without those records it uses increments of cumulative output. Missing events can cause incomplete totals. File formats can change.

**Display rules.** The newest reported limits win for each provider. Windows become stale after ten minutes. An expired window shows a dash until a new reading arrives. Fable appears with an active Fable model and a family limit. Its reset is hidden when it coincides with the main window.

## Sensor

The example creates `sensor.claude_code_main`. Its state counts working Claude sessions and active Codex turns. The number of distinct model cards may be lower.

| Attribute | Contents |
| --- | --- |
| `machine`, `version`, `sent_at` | Computer label, collector version and ISO report time |
| `sessions` | Up to eight working Claude entries with model, effort, context, window, state and last event time |
| `today` | Local day, Claude session and message counts, output tokens, 24 hourly buckets in `byHour`, most recent model in `latest` and optional `limits` and `updatedAt` |
| `today.codex` | Active models, most recent model, hourly output and available quota windows |
| `today.weather` | Optional city, Celsius temperature, weather code, day flag and observation time |
| `status` | Null for compatibility with older templates. New templates omit it. |

The page ignores active rows from computers silent for over three minutes. Same-day output still counts. The screen prioritizes active work and shows up to three provider/model pairs. Context comes from the newest matching execution. Claude activity is inferred from transcript events and the session registry. Waiting, idle and working records older than 15 minutes are excluded from active Claude rows. Codex activity ends on completion, cancellation or three minutes without an event.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Waiting for Home Assistant | Open the dashboard in an authenticated HA tab. Keep the iframe URL under `/local/` on that same server. Check sensor names and `sent_at`. |
| Sensor missing or frozen | Check the webhook secret, local network, template reload and `collector.log` in the data directory. If the webhook ID leaked, replace it at both ends. |
| Wrong reset or graph time | Set the iframe's `tz` to the IANA time zone used by the collectors. Changing the display zone cannot redistribute the hourly counts. |
| No quota reported | Verify `limits.json` or the Codex event source. Only some clients and accounts report limits. |
| No weather | Check `weather.json`, coordinates and outbound access to [Open-Meteo](https://open-meteo.com/en/docs). Wait for the next 15-minute poll. Only fresh observations appear. |
| Task exits immediately | Check for another instance listening on port 47900. Confirm the configured user can read the checkout and logs. |

## Migration and removal

For 0.3 installations, keep your webhook and entity IDs. The template must map `today`, `sessions` and `sent_at`. Replace both web files together. The [0.3 session list and incident card](screenshot.png) rely on fields no longer sent. An older collector cannot supply Codex, quota or weather data.

On Windows, `.\scripts\uninstall-task.ps1` removes the task and leaves the settings in place. Stop a manual collector with Ctrl+C. If you enabled the Claude status line helper, restore your previous command. Remove only the matching HA dashboard and template blocks and their webhook secrets. Preserve unrelated entries under the same keys.
