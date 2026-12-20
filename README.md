# Simulador Pneumático & Biblioteca CAD 3D (`.step`)

**Autor:** Prof. EPAMINONDAS APARECIDO DA SILVA — ENG. ELÉTRICO

Repositório dedicado ao **Simulador Pneumático Interativo (ISO 1219-1 + 3D)** e à biblioteca organizada de modelos CAD 3D no formato **STEP (ISO-10303-21 / AP214)** para componentes industriais (Festo e automação pneumática).

- **Abrir Simulador Online (GitHub Pages):** https://epaminondassilva.github.io/simulador-pneumatico-step/

## Estrutura do Repositório

```text
simulador-pneumatico-step/
├── simulador/                 # Código-fonte do simulador (HTML/CSS/JS)
│   └── README.md
└── steps/                     # Biblioteca de componentes CAD 3D (.step)
    ├── README.md              # Catálogo e especificações dos modelos
    ├── atuadores/             # Cilindros e atuadores pneumáticos
    │   └── Festo_DSBC-32-100-PPVA-N3.step
    ├── valvulas/              # Válvulas direcionais, solenoides e controle de fluxo
    ├── sensores/              # Sensores magnéticos, fins de curso e pressostatos
    ├── conexoes/              # Conexões rápidas, mangueiras e blocos distribuidores
    └── outros/                # Unidades FRL, bases, suportes e acessórios
```

## Modelos Disponíveis

| Componente | Categoria | Especificação | Arquivo |
| --- | --- | --- | --- |
| **Festo DSBC-32-100-PPVA-N3** | Atuadores | Cilindro ISO 15552, Ø32 mm, curso 100 mm, amortecimento pneumático ajustável (PPV), detecção de posição (A) | [`steps/atuadores/Festo_DSBC-32-100-PPVA-N3.step`](steps/atuadores/Festo_DSBC-32-100-PPVA-N3.step) |

## Como adicionar novos arquivos `.step`

1. Salve o novo modelo na subpasta correspondente dentro de `steps/` (`atuadores/`, `valvulas/`, `sensores/`, `conexoes/` ou `outros/`).
2. Utilize nomes padronizados com fabricante e código do modelo (ex.: `Festo_VUVG-B14-B52-ZT-F-1T1L.step`).
3. Atualize a tabela de catálogo em [`steps/README.md`](steps/README.md).
