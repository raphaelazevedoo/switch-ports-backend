# Switch Ports 0.4.5 · 24/12/2026

## Decisões dos 15 casos

A coluna de origem mostra a versão no catálogo auditado. A referência apontada é a release mais recente na consulta, inclusive quando rejeitada. Uma retenção encerra a comparação atual e não certifica a compatibilidade da versão anterior.

| Jogo | Origem | Referência | Decisão |
|---|---|---|---|
| Ace Combat 6: Fires of Liberation | 1.0.3 | [1.2.2](https://github.com/Wivi2013/gracemeria-nx/releases/tag/1.2.2) | Instalador web. O autor exclui o payload do uso direto. O APK oculta o ZIP. |
| Grand Theft Auto: San Andreas | v0.7.0 | [v0.8.0](https://github.com/Holymagi/CarlNX/releases/tag/v0.8.0) | Manter a versão anterior. A nova é prerelease BETA. |
| The Amazing Spider-Man | v1.0.0 | [v1.1.0](https://github.com/daitama/re_tasm-nx/releases/tag/v1.1.0) | Manter o instalador e o NRO anterior. A release não confirma a geração. |
| Tomb Raider (OpenLara) | latest | [latest](https://github.com/XProger/OpenLara/releases/tag/latest) | Manter OpenLara_switch.zip. A tag latest é mutável e não indica avanço de versão. |
| The Legend of Zelda: Phantom Hourglass | v0.2.0 | [switch-v0.2.0](https://github.com/Eladerino/phantom-tracks-nx/releases/tag/switch-v0.2.0) | Manter o NRO individual. O ZIP combinado tem outro layout e o autor não o testou no console. |
| WWE SmackDown! Here Comes the Pain | Instalador web | [v1.2](https://github.com/youlaX/hctp-nx/releases/tag/v1.2) | Manter o instalador. O NRO isolado não substitui a preparação do disco europeu. |
| Test Drive Unlimited | v0.2.1 | [v0.2.2](https://github.com/cellux1002/TDU-nx/releases/tag/v0.2.2) | Aprovar v0.2.2 apenas para tdu-nx.nro ID 929715568. O README da tag confirma Switch 1. |
| The Sims | v1.3.1 | [v1.3.5](https://github.com/Reyanon/VitaSim-NX/releases/tag/v1.3.5) | Manter o ZIP anterior. Traduções são opcionais. A release não identifica a geração. |
| 9Dragons (Cuu Long Tranh Ba) | v1.0.8 | [v1.0.9](https://github.com/BanhMi93P/9dragons-nx/releases/tag/v1.0.9) | Manter v1.0.8 com quatro partes. Sem evidência de geração para a nova tag. Editor PC e atualização incremental não integram a instalação limpa. |
| Prince of Persia: The Sands of Time | v1.1 | [v1.2](https://github.com/barelyagamer/rePOP-Switch/releases/tag/v1.2) | Manter o NRO anterior. Instruções de atualização sem confirmação da geração. |
| Call of Duty: Advanced Warfare | v0.3.5 | [v0.3.5](https://github.com/yassinsolim/aw-nx/releases/tag/v0.3.5) | Manter aw-nx.nro. A variante aw-nx2 não pertence a esta ficha. |
| Kid Icarus: Uprising | v0.4.2 | [v0.4.3](https://github.com/Angle-Brackets/UprisingRecompiled/releases/tag/v0.4.3) | Manter o ZIP anterior. A release oferece várias plataformas e não confirma Switch 1. |
| Oni | Build do repositório | [Projeto](https://github.com/unsupported-transceiver/oni-pc-game-on-nintendo-switch) | Manter o NRO fixado por commit. Sem release versionada. Conferir disponibilidade sem substituir. |
| Demon's Souls | v0.2 | [v0.2](https://github.com/plv890/dsouls-nx/releases/tag/v0.2) | Manter a prévia identificada como tal. Corrigir nome do ZIP para DSouls-NX-0.2.zip. Requer BLES00932. |
| Sonic Rush | sonicrush-nx-0.5.0 | [sonicrush-nx-0.5.0](https://github.com/FurryLilManChild/SonicRush-nx/releases/tag/sonicrush-nx-0.5.0) | Manter a tag específica e o ZIP. Os passos seguem as notas da release e exigem a revisão americana 0. |

[README da tag aprovada](https://github.com/cellux1002/TDU-nx/blob/v0.2.2/README.md)

## Contrato e operação

O painel aceita um arquivo principal ZIP, NRO ou 7z e até nove complementos ZIP, NRO, 7z ou BIN para novas fontes GitHub. Em Source, informe cada nome exato em uma linha. Todos são obrigatórios e pertencem à mesma tag numérica. Não incluir ferramentas opcionais. O registro publicado é imutável quanto à fonte. Mudanças de estrutura exigem outra revisão. Android anterior a 0.4.5 pode rejeitar feeds com novos registros multipartes e conservar o cache. Atualizar os clientes antes de cadastrar o primeiro.

A cada seis horas (minuto 17 UTC), Actions consulta as fontes. O servidor exige indicação explícita de primeira geração nos metadados ou exceção revisada para um artefato específico. Rejeita prévias, ambiguidades conhecidas, arquivos ausentes, duplicações ou etiquetas de segunda geração. Os URLs devem corresponder ao projeto e versão. HEAD exige HTTPS, tipo binário e tamanho positivo. Quando informado pela API, o tamanho deve coincidir na promoção. A troca é em bloco. Falha preserva a seleção anterior e 404 ou 410 no conjunto atual sinaliza remoção. O campo fileCount conta arquivos. installer registra a resposta HTML separadamente para as 37 páginas. O teste não executa JavaScript, não verifica o conteúdo interno dos arquivos e não substitui teste em console. Marcadores de texto são heurísticos.

O catálogo editorial inclui as correções locais da 0.4.4, a orientação de Ace Combat e o nome do ZIP de Demon’s Souls. As demais decisões são retenções, sem alterar as fontes. Para verificar, executar node --test test.cjs e consultar report, status e entries em releases.json. Para restaurar o feed, usar Run workflow com restore apontando para o SHA completo anterior de snapshots. Corrigir ou reverter a mudança em main antes do próximo ciclo agendado.
