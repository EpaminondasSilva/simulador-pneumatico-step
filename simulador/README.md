# Simulador Pneumático ISO 1219 + CAD 3D STEP

Simulador interativo de pneumática e eletropneumática industrial (100% HTML5/CSS/JS, sem dependências externas), integrado ao modelo **Festo DSBC-32-100-PPVA-N3** (ISO 15552) e à biblioteca de arquivos `.step`.

## Recursos

- **6 circuitos industriais ISO 1219-1:** Comando Direto 5/2, Indireto Biestável, Ciclo Automático `A+ A-` com sensores `1S1`/`1S2`, Eletropneumática 24 VDC (`K1`/`Y1`/`Y2`), Segurança Bimanual (Válvula `AND`) e Sequência Industrial `A+ B+ B- A-` com dois cilindros.
- **Física pneumática real:** Unidade FRL ajustável (`0–10 bar`), força de avanço e retorno calculadas a partir das áreas reais do DSBC-32-100 (`Ø32 mm / haste Ø12 mm`), carga axial externa, reguladoras de fluxo `V1`/`V2`, amortecimento pneumático `PPV` e estimativa de consumo em `NL/min`.
- **Visualizador 3D CAD interativo:** Montagem 3D das 11 peças reais do `Festo_DSBC-32-100-PPVA-N3.step` sincronizada com o curso e as câmaras pressurizadas, com **Vista em Corte**, **Vista Explodida** e destaque de peças.
- **Biblioteca & Inspetor `.STEP`:** Lê arquivos `.step` / `.stp` (ISO-10303-21) localmente no navegador, extraindo árvore de peças, contagem de sólidos/faces B-Rep, dimensões em mm e nuvem 3D interativa.

## Como executar localmente

Abra [`index.html`](index.html) no navegador ou sirva a raiz do repositório com qualquer servidor HTTP estático:

```bash
python3 -m http.server 8080
```

Depois acesse `http://localhost:8080/simulador/`.
