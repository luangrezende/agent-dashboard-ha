# Agent Dashboard for Home Assistant

[Português](README.pt-BR.md)

Put Claude Code and Codex side by side on a Home Assistant display. Check which models are running, how much context they use and when your limits reset.

[Run the demo](#quick-start) · [Connect Home Assistant](#installation) · [Collector reference](docs/reference.md)

<p align="center">
  <img src="docs/images/dashboard.gif" width="600" alt="Dashboard with quota meters, an hourly token chart and three models with separate effort indicators">
</p>

The animation uses simulated activity from two computers. You can preview the dashboard without an account or webhook.

## What it does

- Shows up to three recent models. If the same model runs at different effort levels, the meters identify each computer.
- Displays context usage and available quota windows. The white marker shows the elapsed share of the window.
- Charts hourly output tokens across computers. The chart resets at local midnight.
- Adds optional local weather through Open-Meteo.

## Quick start

Use Git and Node.js 20.1 or newer. There are no npm packages to install.

```sh
git clone https://github.com/luangrezende/agent-dashboard-ha.git
cd agent-dashboard-ha
npm run demo
```

Open [the demo](http://127.0.0.1:4173/) or [the Portuguese demo](http://127.0.0.1:4173/?lang=pt-BR). It binds to loopback and uses sample data. Stop it with Ctrl+C.

## Installation

To show your own data, run Home Assistant on the same network as a computer with Claude Code or Codex. Each computer reports to its own webhook.

### 1. Add the sensor and dashboard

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

### 2. Start the collector

From the checkout, run an elevated PowerShell as the Windows user who runs the coding tools. Replace the server address.

```powershell
.\scripts\install-task.ps1 -HaUrl 'http://homeassistant.local:8123' -Label 'Desktop'
```

Enter the webhook ID at the hidden prompt. The installer saves the configuration, sends a test report and starts the `ClaudeCodeHA` task. Keep the checkout in place. See [manual setup](docs/reference.md#manual-setup) for Linux, macOS or foreground use.

### 3. Verify the report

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
- For another PC, duplicate the webhook trigger and sensor block. Give it a new secret, name, unique ID and entity ID under `sensor.claude_code_`. Reload the templates and repeat step 2 with a distinct label. Use one time zone across computers and one shared account per provider.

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
