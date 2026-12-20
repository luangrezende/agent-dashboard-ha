# agent-dashboard-ha

[Português](README.pt-BR.md)

[![CI](https://github.com/luangrezende/agent-dashboard-ha/actions/workflows/ci.yml/badge.svg)](https://github.com/luangrezende/agent-dashboard-ha/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

See Claude Code and Codex side by side on a Home Assistant dashboard. Check model effort, context and time to the next quota reset from a wall display or an Echo Show that already displays Home Assistant.

![Sample dashboard showing Claude and Codex limits, hourly output and three models with effort meters for two computers](docs/images/dashboard.png)

*Sample data. Run `npm run demo` to try the page locally.*

## What it does

- Shows up to three distinct models, prioritizing recent activity. If a model runs at different effort levels, each meter names the computer.
- Shows context from the latest matching execution. Between tasks, a provider can show its last model with the time of last use.
- Charts hourly output tokens across computers. The chart resets at local midnight.
- Displays reported quota windows, usage percentages and reset times. White markers indicate elapsed time in each window. Claude limits require the optional [status line setup](#claude-limits).
- Supports optional weather from Open-Meteo.

## Quick start

Use Git and Node.js 20.1 or newer. For live data, use Home Assistant on the same network and Claude Code or Codex. There are no npm dependencies to install.

### 1. Preview the dashboard

```sh
git clone https://github.com/luangrezende/agent-dashboard-ha.git
cd agent-dashboard-ha
npm run demo
```

Open [the demo](http://127.0.0.1:4173/) or [the Portuguese demo](http://127.0.0.1:4173/?lang=pt-BR). It binds to loopback and uses sample data. Stop it with Ctrl+C.

### 2. Add the sensor and dashboard

1. Generate a long random webhook ID in a password manager. Save it in `secrets.yaml` under `claude_code_webhook_main` and keep the value for the installer.
2. Merge [ha/configuration.yaml](ha/configuration.yaml) into `<config>/configuration.yaml`. Keep one `template:` and one `recorder:` section. Keep `local_only: true`.
3. Copy both files in [ha/www](ha/www) to `<config>/www/`. Copy [ha/dashboard.yaml](ha/dashboard.yaml) to `<config>/claude-code-dashboard.yaml`.
4. Merge this dashboard entry into `configuration.yaml`. Check the configuration in Home Assistant and restart it.

```yaml
lovelace:
  dashboards:
    lovelace-claude-code:
      mode: yaml
      filename: claude-code-dashboard.yaml
      title: Claude Code & Codex
      icon: mdi:robot
      show_in_sidebar: true
```

Open `/lovelace-claude-code/claude-code` on your HA server. The iframe reads the authenticated HA page on the same origin. Opening the HTML directly leaves it waiting for HA. For a simpler display, use the [Markdown card](ha/lovelace-card.yaml).

### 3. Start the collector

From the checkout, run an elevated PowerShell as the Windows user who runs the coding tools. Replace the server address.

```powershell
.\scripts\install-task.ps1 -HaUrl 'http://homeassistant.local:8123' -Label 'Desktop'
```

Enter the webhook ID at the hidden prompt. The installer saves the configuration, sends a test report and starts the `ClaudeCodeHA` task. Keep the checkout in place. See [manual setup](docs/reference.md#manual-setup) for Linux, macOS or foreground use.

### 4. Verify the report

Run a task in either coding tool. Open **Developer Tools → States** in HA and inspect `sensor.claude_code_main`. Check that `sent_at` advances within a minute and `version` reads `0.4.0`. An HTTP 200 alone cannot confirm that HA registered the webhook.

## Configuration

### Claude limits

Claude Code can send quota data to a [status line command](https://code.claude.com/docs/en/statusline). If you have no custom status line, merge this into `~/.claude/settings.json`. Use the absolute path of your checkout.

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"C:/tools/agent-dashboard-ha/scripts/statusline.mjs\""
  }
}
```

Start a new Claude Code session. The command displays limits in your terminal and writes a small `limits.json` when quota fields are present. If you already have a status line, [preserve its output with a wrapper](docs/reference.md#quota-sources). Some plans or clients omit quota fields. Fable needs a separate family limit. Codex limits come from local usage events.

### Weather and display options

- Create `weather.json` in the [data directory](docs/reference.md#manual-setup) on one computer. Use public city-centre coordinates, for example `{"city":"Lisbon","latitude":38.72,"longitude":-9.14}`. Restart the collector. [Open-Meteo](https://open-meteo.com/) receives the coordinates every 15 minutes. Readings expire after an hour.
- English and the browser time zone are the defaults. For a Portuguese kiosk, change the iframe URL to `/local/claude-code.html?lang=pt-BR&tz=America/Sao_Paulo`.
- For another PC, duplicate the webhook trigger and sensor block. Give it a new secret, name, unique ID and entity ID under `sensor.claude_code_`. Reload the templates and repeat step 3 with a distinct label. Use one time zone across computers and one shared account per provider.

## How it works

A Node.js collector reads local JSONL files incrementally and posts summaries to a LAN webhook. The page reads the HA frontend state. The collector does not read provider credentials. Protect the local configuration, which contains the webhook ID.

The report includes machine labels and model activity. Prompts, replies, titles, project names, commands and raw logs stay off the webhook. See the [data reference](docs/reference.md) for exact fields and limitations. This project is independent of Anthropic and OpenAI.

## Updating

If you cloned `claude-code-ha`, keep the checkout in place and run `git remote set-url origin https://github.com/luangrezende/agent-dashboard-ha.git` for an HTTPS clone. Existing settings, sensor IDs and scheduled tasks still work.

1. Back up the HA YAML and local settings. Run `git pull --ff-only` in the checkout on each computer.
2. Copy both files from `ha/www/` again. When upgrading from 0.3, review the YAML changes and replace the optional Markdown card. Preserve existing webhook IDs and sensor names.
3. In elevated PowerShell run `Stop-ScheduledTask -TaskName ClaudeCodeHA` followed by `Start-ScheduledTask -TaskName ClaudeCodeHA`. For manual use restart `node src/collector.mjs`.
4. Check the sensor version and timestamp. Refresh the dashboard once if the previous page was cached.

Version 0.4 drops project names, titles, inactive session rows and service incidents. Review automations that depend on those fields. See [migration and removal](docs/reference.md#migration-and-removal).

## Development

`node --test` runs tests with temporary files and a loopback webhook. `npm run demo` serves the dashboard with synthetic data. The HTML and ES modules run directly without a build step.

## License

[MIT](LICENSE).
