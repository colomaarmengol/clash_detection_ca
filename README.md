# clash_detection_ca: detecció de col·lisions per a BIMROCKET

Mòdul extern de [BIMROCKET](https://github.com/bimrocket/bimrocket) fet per Coloma+Armengol. Detecta col·lisions entre grups d'elements configurables (per disciplina, codi GuBIM, classe IFC o qualsevol propietat), com BIMcollab Zoom o BIMvision. També pot importar la matriu de col·lisions i les fites del BEP de l'AMB.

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
| **Configuracions** | Una configuració és un conjunt de grups i proves. El mòdul en porta una per disciplines. Se'n poden fer més (duplicar), exportar-les i importar-les en JSON per compartir-les, i importar-les del **BEP de l'AMB (.xlsx)**: cada codi de la matriu 6.3.2 es converteix en un grup, i cada fita, en una prova amb les combinacions marcades, la tolerància del color de la cel·la (llegenda de la pestanya 6.3: 1, 3 o 5 cm) i les dates de la pestanya 6.1.5 (lliurament del model, revisió i inici d'obra). Les fites «sota rasant» i «sobre rasant» queden limitades a aquesta zona. Les configuracions es desen al navegador. |
| **Grups d'elements** | Condicions sobre el codi de classificació (`IfcClassificationReference` o la propietat `…ClassificacioCodi`), la classe IFC, la disciplina, el model, la planta, el nom o tipus, o qualsevol propietat. Operadors «és», «comença per» i «conté», diversos valors separats per «;», condicions per incloure o per excloure, i «qualsevol» o «totes». Cada grup mostra quants elements té als models carregats i es poden seleccionar al visor. |
| **Què veuran les proves** | Elements sense codi de classificació, fora de tots els grups i que no entren a cap prova activa, amb un botó per seleccionar-los. Cada prova avisa dels grups que no tenen cap element als models. |
| **Models i disciplines** | Si cada disciplina és un IFC (model federat), se'n tria la disciplina per a cada model; el nom del fitxer ja la proposa (ARQ, EST/STR, MEP, HVAC…). Si no, cada element es classifica per la seva classe IFC: els murs i les lloses portants (`LoadBearing`) van a estructura. |
| **Elements de referència** | Dins d'un model amb disciplina, els elements de l'altra família (per exemple, murs copiats al model d'instal·lacions) no es comproven, perquè no repeteixin les col·lisions del seu model. |
| **Proves (A ↔ B)** | Grups a cada costat i, si cal, només algunes combinacions (matriu). N'hi ha de dos tipus: **dura**, on es descarten les penetracions iguals o menors que la tolerància, i **distància**, que troba elements més a prop que la distància mínima. Zona: tot el model, sota rasant o sobre rasant. Per defecte: EST ↔ INST, ARQ ↔ INST i INST ↔ INST, i desactivades EST ↔ ARQ i INST · EST a 50 mm. |
| **Opcions** | Només els elements visibles. Ignorar els accessoris amb els trams de la mateixa xarxa i del mateix sistema (conductes amb conductes, canonades amb canonades). Incloure els IfcSpace. Cota de rasant: automàtica (NPB, PB, P.0…) o una planta triada. |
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
ui/                    ClashPanel (interfície), SetsEditor (grups), TestsEditor (proves i matriu),
                       ClashToolPanel (panell a l'esquerra), ClashView (colors i càmera)
engine/                Disciplines, ElementIndex, ElementSets (grups i proves), ClashEngine,
                       ClashStore (configuracions i estats), Presets (configuració per disciplines)
io/                    ClashExport (CSV, BCF), ZipWriter, XlsxReader (xlsx sense biblioteques), BepImport (BEP AMB)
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
- Els grups importats del BEP agafen el codi exacte de cada cel·la de la matriu. Si un element porta un codi de nivell superior (per exemple `50.30.40` en lloc de `50.30.40.10`), només entra si aquest codi també és a la matriu. Es pot canviar l'operador a «comença per».
- Els elements sense codi (per exemple, l'aïllament de conductes, `IfcCovering`) no entren a cap grup del BEP i no es comproven.
