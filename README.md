| Campo | Valor |
|---|---|
| Projeto | Elas em Jogo — versão gratuita |
| Classificação | Uso interno · Código-fonte |
| Data | 2026-12-04 |
| Versão | 2.1.0 |
| Estado | Pronto para GitHub Pages |

# Elas em Jogo

Site estático de desporto feminino (SL Benfica, Liga Placard Futsal, Liga BPI, Liga Lidl Voleibol, Europa e Seleção). **Custo: zero.** Sem servidores, sem chaves de API, sem créditos.

## Ficheiros

```
index.html          página
assets/styles.css   design
assets/app.js       lógica (separadores, filtros, contagem decrescente)
dados.json          TODOS os dados — é o único ficheiro a editar
.nojekyll           necessário para o GitHub Pages
```

## Como atualizar os dados (no telemóvel)

1. Abre o repositório no GitHub → `dados.json` → ícone ✏️ (Edit).
2. Altera o que for preciso (ver formato abaixo).
3. Atualiza `meta.updatedAt` com a data/hora atual.
4. Na competição atualizada, muda `meta.sections` de `"demo"` para `"real"`.
5. **Commit changes**. O site atualiza em 1–2 minutos.

## Formato

**Resultado** (em `results`):
```json
{ "date": "2026-12-06T18:00:00Z", "round": "Jornada 11", "home": "SL Benfica", "away": "Sporting CP", "homeScore": 3, "awayScore": 1, "venue": "Pavilhão Fidelidade" }
```
Voleibol: `homeScore`/`awayScore` são sets; opcional `"sets": "25-20, 23-25, 25-18, 25-21"`.

**Próximo jogo** (em `fixtures`):
```json
{ "date": "2026-12-13T18:00:00Z", "round": "Jornada 12", "home": "SL Benfica", "away": "Nun'Álvares", "venue": "Pavilhão Fidelidade", "broadcaster": "BTV" }
```
Seleção: acrescentar `"competition": "Qualificação Europeu"`, `"Europeu"`, `"Mundial"` ou `"Amigável"`.

**Classificação** (em `standings`):
- Futsal/futebol: `pos, team, played, won, drawn, lost, gf, ga, points, form`
- Voleibol: `pos, team, played, won, lost, setsFor, setsAgainst, points, form`
- `form`: últimos jogos, ex. `"VVEDV"` (V vitória, E empate, D derrota).

**Bilhetes de um jogo** (opcional, em `fixtures`):
```json
"tickets": { "url": "https://…página oficial…", "info": "À venda a partir de…" }
```

**Clubes** (`clubs`, chave = nome da equipa tal como aparece nos jogos): `full`, `city`, `site`, `tickets`, `ticketInfo`, `venues` (por modalidade), `coaches` (por modalidade), `squads` (por modalidade: lista de grupos `{ "group": "Defesas", "players": [{ "n": 5, "name": "…" }] }`), `squadSources`.

**Canais** (`channels`): `owner`, `type`, `how` (como ver). O campo `broadcaster` de um jogo deve usar o mesmo nome (ex. `"Canal 11"`).

**Horas:** em dezembro, Lisboa = UTC, por isso `18:00Z` = 18h00. No horário de verão (fim de março a fim de outubro), subtrai 1 hora (ex.: jogo às 18h00 → `17:00Z`).

Se o JSON ficar com um erro (vírgula ou aspas em falta), o site mostra "Não foi possível carregar os dados". Basta corrigir o ficheiro.

## Publicação (GitHub Pages)

Settings → Pages → Source: **Deploy from a branch** → Branch: **main** / **(root)** → Save.
Endereço: `https://<utilizador>.github.io/elas-em-jogo/`
