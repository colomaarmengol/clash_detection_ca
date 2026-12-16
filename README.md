# clash_detection_ca: detecció de col·lisions per a BIMROCKET

Mòdul extern de [BIMROCKET](https://github.com/bimrocket/bimrocket) fet per Coloma+Armengol. Detecta col·lisions entre les disciplines d'un model (arquitectura, estructura i instal·lacions), com BIMcollab Zoom o BIMvision.

**URL del mòdul:** https://colomaarmengol.github.io/clash_detection_ca

## Com es carrega

- **Des del BIMROCKET:** Configuració → Mòduls → Afegir. S'hi enganxa la URL i s'aplica.
- **Amb un paràmetre:** `app.html?modules=base,design,analysis,bim,gis,control,https://colomaarmengol.github.io/clash_detection_ca`

Funciona amb el nucli de Sant Feliu (branca `develop`, r925), que és el que té la instància C+A.

Per obrir l'eina:
- amb el nucli sol: menú Anàlisi → Col·lisions, o el botó de la barra d'eines;
- amb el mòdul `upc` actiu: carril esquerre → Eines → Col·lisions.

## Què fa

| Part | Detall |
|---|---|
| **Models i disciplines** | Si cada disciplina és un IFC (model federat), se'n tria la disciplina per a cada model; el nom del fitxer ja la proposa (ARQ, EST/STR, MEP, HVAC…). Si no, cada element es classifica per la seva classe IFC: els murs i les lloses portants (`LoadBearing`) van a estructura. |
| **Elements de referència** | Dins d'un model amb disciplina, els elements de l'altra família (per exemple, murs copiats al model d'instal·lacions) no es comproven, perquè no repeteixin les col·lisions del seu model. |
| **Proves (regles A ↔ B)** | Disciplines a cada costat. N'hi ha de dos tipus: **dura**, on es descarten les penetracions iguals o menors que la tolerància, i **distància**, que troba elements més a prop que la distància mínima. Per defecte: EST ↔ INST, ARQ ↔ INST i INST ↔ INST, i desactivades EST ↔ ARQ i INST · EST a 50 mm. |
| **Opcions** | Només els elements visibles. Ignorar els accessoris amb els trams de la mateixa disciplina. Incloure els IfcSpace. |
| **Resultats** | Filtres per prova i per estat. Agrupació per prova, element o planta. Navegació amb ← → i amb les fletxes del teclat. Botó per seleccionar els dos elements. |
| **Estats** | Nova, Activa, Revisada, Aprovada i Resolta, com BIMcollab. Es desen al navegador per a cada conjunt de models. En tornar a fer la detecció, una col·lisió que es repeteix passa a Activa, la que ja no hi és passa a Resolta i la resta conserva el seu estat. |
| **Vista** | A en vermell i B en verd. La resta del model es pot deixar tal com és, transparent o amagada. La càmera de l'Òrbita se centra a la col·lisió. |
| **Exportació** | **CSV** per a Excel (`;` i coma decimal) i **BCF 2.1** (`.bcfzip`): un tema de tipus «Colisió» per col·lisió, com al panell Notes, amb el punt de vista (càmera, selecció i colors) i una captura. S'exporta el que mostra la llista filtrada. |

## Com funciona la detecció

1. **Fase ampla:** *sweep and prune* de les capses de cada element en coordenades món.
2. **Fase exacta:** intersecció de triangles amb un BVH per element ([three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh), MIT, a `lib/`). També detecta un element sencer dins d'un altre.
3. **Penetració:** es mostregen les arestes de cada element dins de l'altre, i la mostra més profunda dona la penetració. Així, els elements que només es toquen (un mur sobre una llosa, una porta dins del seu forat) no surten com a col·lisió.

Model de prova (projecte de mostra de Revit en IFC4: ARC + STR + MEP, 11.400 elements): **313 col·lisions en uns 2 s**.

## Estructura

```
module.js              activació: menú, barra d'eines i Eines del carril UPC
metadata.json          nom clash_detection_ca, prioritat 110 (després del mòdul upc)
tools/                 ClashDetectionTool
ui/                    ClashPanel (interfície), ClashToolPanel (panell a l'esquerra), ClashView (colors i càmera)
engine/                Disciplines, ElementIndex, ClashEngine, ClashStore
io/                    ClashExport (CSV, BCF), ZipWriter
i18n/                  clash.js (en), clash_ca.js, clash_es.js
assets/                css (mateix estil que els panells UPC) i icones
lib/three-mesh-bvh/    biblioteca externa (MIT)
```

L'estil i l'estructura segueixen el mòdul `upc` (panells a l'esquerra, variables del tema, interruptors i xips), perquè més endavant es pugui fusionar amb aquest mòdul.

## Publicació

GitHub Pages publica la branca `main` tal com és, sense cap compilació. Cada push a `main` actualitza la URL del mòdul en un o dos minuts.

## Limitacions conegudes

- La penetració és una estimació a partir de mostres, no un càlcul exacte de volum.
- Amb malles que no són tancades (arbres, mobiliari RPC), la prova de «dins» pot donar penetracions grans.
- Les coordenades del BCF són les de l'escena del BIMROCKET, que pot haver reduït les coordenades del model.
