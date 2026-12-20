# Agent Dashboard para Home Assistant

[English](README.md)

Acompanhe Claude Code e Codex lado a lado no Home Assistant. Veja quais modelos estão ativos, quanto contexto usam e quando as cotas serão renovadas.

[Testar a tela](#início-rápido) · [Conectar ao Home Assistant](#instalação) · [Referência do coletor](docs/reference.md)

<p align="center">
  <img src="docs/images/dashboard.gif" width="600" alt="Painel com cotas, tokens por hora e três modelos com indicadores de esforço separados">
</p>

A animação simula o uso em dois computadores. A demonstração funciona sem conta ou webhook e também está disponível em português.

## O que faz

- Até três modelos distintos, com prioridade para os mais recentes em atividade. Se o esforço variar entre PCs, cada conjunto de barrinhas identifica a máquina.
- Contexto da execução mais recente de cada modelo. Quando o provedor está ocioso, a tela pode indicar o último modelo e a hora de uso.
- Tokens de saída de hoje, somados por provedor e por hora.
- Percentual usado e tempo até a renovação. A marca branca indica quanto tempo da janela já passou. A cota do Fable depende de uma medição específica.
- Temperatura e condição do tempo opcionais.

## Início rápido

Use Git e Node.js 20.1 ou superior. Não é preciso instalar pacotes npm.

```sh
git clone https://github.com/luangrezende/agent-dashboard-ha.git
cd agent-dashboard-ha
npm run demo
```

Abra a [demonstração em português](http://127.0.0.1:4173/?lang=pt-BR). Ela usa dados fictícios e só atende no computador local. Encerre com Ctrl+C.

## Instalação

Para exibir seus dados, use o Home Assistant na mesma rede de um PC com Claude Code ou Codex. Cada computador envia dados para um webhook próprio.

### 1. Crie o sensor e o painel

1. Gere um identificador longo e aleatório em um gerenciador de senhas. No `secrets.yaml` do HA, crie a chave `claude_code_webhook_main` com esse valor. Guarde o identificador para o instalador.
2. Incorpore [ha/configuration.yaml](ha/configuration.yaml) ao `configuration.yaml` do HA. Se já houver `template:` ou `recorder:`, junte o conteúdo sob as chaves existentes. Mantenha `local_only: true`.
3. Copie os dois arquivos de [ha/www](ha/www) para `<config>/www/`. Copie [ha/dashboard.yaml](ha/dashboard.yaml) para `<config>/claude-code-dashboard.yaml`.
4. No arquivo do painel, ajuste a URL do iframe para `/local/claude-code.html?lang=pt-BR&tz=America/Sao_Paulo`. Troque o fuso se necessário.
5. Acrescente o painel em `configuration.yaml`. Se já existir `lovelace:`, inclua só a entrada nova em `dashboards:`.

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

6. Verifique a configuração no Home Assistant e reinicie o HA. Abra o painel pela barra lateral. O caminho é `/lovelace-claude-code/claude-code`. O iframe usa a sessão autenticada do HA. Abrir o HTML isolado deixa a tela aguardando conexão.

Para usar só um cartão, cole [ha/lovelace-card.yaml](ha/lovelace-card.yaml) no editor de um cartão Markdown.

### 2. Instale o coletor

No Windows, abra o PowerShell como administrador com o mesmo usuário que executa as ferramentas de IA. Entre na pasta clonada, ajuste o endereço do HA e rode o instalador.

```powershell
.\scripts\install-task.ps1 -HaUrl 'http://homeassistant.local:8123' -Label 'Principal'
```

Informe o identificador do webhook no campo oculto. O instalador salva a configuração em `%LOCALAPPDATA%\claude-code-ha\config.json`, envia uma leitura de teste e inicia a tarefa `ClaudeCodeHA`. Mantenha o repositório nessa pasta.

No Linux e no macOS, crie `~/.claude-code-ha/config.json` com `haUrl`, `webhookId` e `label`. Use `node src/collector.mjs --once` para enviar uma leitura e `node src/collector.mjs` para manter a coleta. Veja o [exemplo de configuração](docs/reference.md#manual-setup).

### 3. Confira o resultado

Faça uma tarefa no Claude Code ou no Codex. Em **Ferramentas de desenvolvedor → Estados**, confira `sensor.claude_code_main`. O atributo `sent_at` deve avançar a cada minuto e `version` deve mostrar `0.4.0`. Uma resposta HTTP 200 sozinha não comprova que o HA registrou o webhook.

## Configuração

### Cotas do Claude e do Codex

O Codex informa limites nos eventos locais quando estão disponíveis. Para o Claude, use a [linha de status do Claude Code](https://code.claude.com/docs/en/statusline). Se ainda não tiver uma personalizada, incorpore este bloco ao `~/.claude/settings.json` e substitua o caminho pelo caminho absoluto do repositório.

```json
{
  "statusLine": {
    "type": "command",
    "command": "node \"C:/tools/agent-dashboard-ha/scripts/statusline.mjs\""
  }
}
```

Abra uma nova conversa no Claude Code. Quando houver dados, o comando atualiza `limits.json` na pasta do coletor e exibe os percentuais no terminal. Se já usa uma linha personalizada, veja [como preservar a saída atual](docs/reference.md#quota-sources). A disponibilidade depende do plano e do cliente.

### Clima

Crie `weather.json` na mesma pasta do `config.json` em um único PC. Use o centro público da cidade, como neste exemplo para Lisboa.

```json
{"city":"Lisboa","latitude":38.72,"longitude":-9.14}
```

Reinicie o coletor. A consulta ao [Open-Meteo](https://open-meteo.com/) envia apenas as coordenadas e os parâmetros meteorológicos a cada 15 minutos. O painel esconde leituras com uma hora ou mais. Remova o arquivo e reinicie o coletor para desativar.

### Segundo computador

Duplique o bloco de gatilho e sensor no HA com outro segredo de webhook, nome, `unique_id` e `default_entity_id`, por exemplo `sensor.claude_code_laptop`. Mantenha o prefixo `sensor.claude_code_`. Recarregue as entidades de modelo ou reinicie o HA. Repita a instalação no segundo PC com outro `-Label`. Use o mesmo fuso nos PCs. A tela considera uma conta compartilhada por provedor.

## Como funciona

O coletor lê os registros locais conforme chegam novas linhas. Envia ao Home Assistant um resumo por webhook. O painel lê o estado dos sensores na sessão já autenticada do navegador.

## Privacidade

O coletor lê registros locais e envia ao HA os campos do [resumo de atividade](docs/reference.md#sensor). Comandos, conversas, nomes de projetos e títulos ficam fora do envio. O coletor não lê as credenciais dos provedores. Proteja a pasta de dados, pois o identificador do webhook fica em texto simples no arquivo de configuração.

## Atualização

Se você clonou `claude-code-ha` por HTTPS, mantenha a pasta atual e rode `git remote set-url origin https://github.com/luangrezende/agent-dashboard-ha.git`. As configurações, os sensores e a tarefa agendada continuam funcionando.

1. Faça uma cópia dos arquivos YAML e das configurações locais. Em cada PC, entre no repositório e rode `git pull --ff-only`.
2. Copie de novo os dois arquivos de `ha/www/` para `<config>/www/`. Se veio da versão 0.3, revise os exemplos YAML e o cartão Markdown. Preserve seus identificadores de webhook e de entidade.
3. Reinicie o processo manual ou, no PowerShell elevado, execute os dois comandos abaixo.

```powershell
Stop-ScheduledTask -TaskName ClaudeCodeHA
Start-ScheduledTask -TaskName ClaudeCodeHA
```

4. Confira `version` e `sent_at` em cada sensor. Se ainda aparecer a tela antiga, recarregue o navegador do painel.

Na versão 0.4, o coletor deixou de enviar títulos, projetos, sessões inativas e incidentes. Revise automações que usavam esses campos. Para remover a tarefa, execute `.\scripts\uninstall-task.ps1`. A configuração local permanece no disco.

## Desenvolvimento

`node --test` executa os testes com arquivos temporários e webhook local. `npm run demo` abre o servidor de demonstração. O HTML e o JavaScript não precisam de compilação.

## Licença

[MIT](LICENSE).
