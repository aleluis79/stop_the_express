# Créditos, licencias y procedencia de assets

## Resumen

| Componente | Uso en el proyecto | Licencia | Origen |
|---|---|---|---|
| Código del juego, HTML, CSS, JS | Lógica, render, UI, tests | **MIT** | Original, creado para este proyecto (2026) |
| Modelos 3D, texturas Canvas, cielo shader, partículas | Tren, personajes, escenarios, cabina | **MIT** | Original, generado por código en `src/render/` |
| Música de fondo (8 pistas MP3) | Menú, techos, vagones, locomotora, victoria, game over | **CC BY 4.0** | Kevin MacLeod (incompetech.com) y Jesse Spillane (Free Music Archive); ver tabla abajo |
| Efectos de sonido (SFX) | ~25 efectos sintetizados en Web Audio | **MIT** | Original, `src/game/audio.js` |
| Three.js `0.187.0` | Render WebGL2 | **MIT** | https://github.com/mrdoob/three.js |
| Three.js addons | `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `OutputPass`, `RoomEnvironment`, `RoundedBoxGeometry` | **MIT** | Incluidos en el paquete `three` |
| `pixelfx` `0.3.1` | Efectos pixel-art 2D superpuestos | **MIT** | https://github.com/patch-gg/pixelfx |
| Bungee (David Jonathan Ross) | Tipografía display | **SIL OFL 1.1** | Paquete `@fontsource/bungee` |
| Archivo / Archivo Variable (Omnibus-Type) | Tipografía de interfaz | **SIL OFL 1.1** | Paquete `@fontsource-variable/archivo` |
| Vite `8.4.4` | Bundler y servidor | **MIT** | https://vite.dev |
| Vitest `5.1.2` | Tests unitarios | **MIT** | https://vitest.dev |
| Playwright `1.66.0` | Playtest de navegador | **Apache-2.0** | https://playwright.dev |

Las licencias completas de dependencias se distribuyen dentro de `node_modules/` (por ejemplo `node_modules/pixelfx/LICENSE`, `node_modules/three/LICENSE`, `node_modules/@fontsource/bungee/LICENSE`).

> **Alcance de la licencia MIT del proyecto:** cubre el código, el arte procedural, la interfaz, los textos y los SFX creados para este juego. **No cubre las 8 pistas de música**, que siguen siendo obras de sus autores bajo **CC BY 4.0** y se incluyen aquí con atribución y cambios indicados.

## Música de fondo (CC BY 4.0)

Todas las pistas provienen de fuentes públicas bajo **Creative Commons Atribución 4.0 Internacional**:
https://creativecommons.org/licenses/by/4.0/

**Cambios realizados para este juego:** recorte de silencios al inicio y al final, fundidos cortos de entrada/salida, normalización de sonoridad EBU R128 a ~−16 LUFS (pico real ≤ −1 dBFS) y recodificación a MP3 estéreo CBR de 128 kbps / 44,1 kHz con etiquetas ID3. No se alteraron las composiciones ni las interpretaciones. Los archivos finales viven en `public/audio/music/`, junto a una copia de esta atribución en `public/audio/music/CREDITS.txt` que se publica con el build.

| Archivo | Obra | Autor / fuente | Licencia | Duración editada | Cambios |
|---|---|---|---|---|---|
| `del-rio-bravo.mp3` | *Del Rio Bravo* (ISRC USUAN1900031) | Kevin MacLeod — https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1900031 | CC BY 4.0 | 3:20 | Recorte de cola, fundido final, normalización |
| `tango-de-manzana.mp3` | *Tango de Manzana* (ISRC USUAN1100404) | Kevin MacLeod — https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100404 | CC BY 4.0 | 3:01 | Recorte, microfundido final, normalización |
| `no-frills-comparsa.mp3` | *No Frills Comparsa* (ISRC USUAN1100285) | Kevin MacLeod — https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100285 | CC BY 4.0 | 2:38 | Recorte, fundido final, normalización |
| `notanico-merengue.mp3` | *Notanico Merengue* (ISRC USUAN1100130) | Kevin MacLeod — https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100130 | CC BY 4.0 | 2:58 | Recorte de silencios, fundidos, normalización |
| `wepa.mp3` | *Wepa* (ISRC USUAN1700020) | Kevin MacLeod — https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1700020 | CC BY 4.0 | 3:13 | Recorte de silencios, fundidos, normalización |
| `torchlight-tango.mp3` | *Torchlight Tango Main Theme* (álbum *The Laundry Cycle*, instrumental) | Jesse Spillane — https://freemusicarchive.org/music/Jesse_Spillane/The_Laundry_Cycle/Jesse_Spillane_-_The_Laundry_Cycle_-_04_Torchlight_Tango_Main_Theme/ | CC BY 4.0 | 3:17 | Recorte, fundido final, normalización |
| `peppy-pepe.mp3` | *Peppy Pepe* (ISRC USUAN1100115) | Kevin MacLeod — https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100115 | CC BY 4.0 | 2:37 | Recorte, fundido final, normalización |
| `duet-musette.mp3` | *Duet Musette* (ISRC USUAN1100250) | Kevin MacLeod — https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100250 | CC BY 4.0 | 2:19 | Recorte, fundido final, normalización |

Texto de atribución sugerido para copias externas:

> "Del Rio Bravo", "Tango de Manzana", "No Frills Comparsa", "Notanico Merengue", "Wepa", "Peppy Pepe" y "Duet Musette" by Kevin MacLeod (incompetech.com), licensed under Creative Commons: By Attribution 4.0. "Torchlight Tango Main Theme" by Jesse Spillane (Free Music Archive), licensed under CC BY 4.0. Trimmed, faded and loudness-normalised for *Stop the Express: Expreso del Roca*.

La procedencia de cada pista se verificó en la ficha del autor antes de descargarla (ISRC en Incompetech; licencia CC BY 4.0 visible en la ficha de Free Music Archive). El catálogo, las playlists y las URLs viven en `src/game/music.js`; el reproductor en `src/game/music-player.js`.

## `pixelfx`: efectos utilizados

Importados sin modificar desde `pixelfx/fx/...` en `src/render/fx.js`:

| Efecto | Momento de uso |
|---|---|
| `pickups/collect-burst` | Recoger medialunas, mates y la llave dorada |
| `impacts/crit-hit` | Patadas y pisotones a Rojos |
| `impacts/hit-spark` | Impactos de chimango |
| `ui/combo-counter` | Al alcanzar el multiplicador máximo x5 (tarjeta “x5 COMBO”) |
| `ui/confetti` | Pantalla de victoria |
| `transitions/pixel-dissolve` | Transición techo → interior → locomotora |

`pixelfx` incluye a su vez código adaptado de Sprite Fusion (Hugo Duprez) bajo licencia MIT; ver `node_modules/pixelfx/LICENSE` y `NOTICE.md` del paquete.

## Fuentes

- **Bungee** — Copyright 2018 The Bungee Project Authors (https://github.com/djrrb/Bungee), SIL Open Font License 1.1.
- **Archivo** — Copyright 2017 The Archivo Project Authors (https://github.com/Omnibus-Type/Archivo), SIL Open Font License 1.1.

Se cargan localmente desde el bundle (no hay pedidos a Google Fonts ni a CDNs externos en tiempo de ejecución).

## Assets originales del juego

Salvo los 8 MP3 de `public/audio/music/`, no hay archivos de imagen, modelo, audio ni video externos en `public/` ni en `src/`: el contenido visual y los SFX se generan en tiempo de ejecución.

- **Modelos low-poly:** `src/render/models.js` (coches, locomotora, coche observación, Rojos, guarda, chimango, medialuna, mate, tuerca, perno, llave, espectro, carrito de café, argollas, cabina).
- **Texturas:** `src/render/textures.js` (livery de coches y locomotora, paredes interiores, carteles de estación, cielo costero, cuadro de instrumentos, edificios, campos, carteles de “MAR DEL PLATA”, etc.).
- **Escenario:** `src/render/backdrop.js` (vías, durmientes, campos con surcos, árboles instanciados, molinos, estancias, silos, vacas, palmeras, pueblos, ciudad y mar).
- **Cielo:** shader GLSL original en `src/render/world.js`.
- **Música de fondo:** las 8 pistas CC BY 4.0 listadas arriba, con reproducción, playlists y crossfades implementados en `src/game/music-player.js`.
- **Efectos de sonido:** síntesis original con osciladores, ruido y filtros de Web Audio en `src/game/audio.js` (~25 efectos; no provienen de las pistas musicales ni de bancos de sonido).
- **Iconografía e interfaz:** SVG inline y CSS originales en `index.html` y `src/styles/main.css` (ornamentos de fileteado estilizados propios).

## Ambientación histórica y marcas

- **Stop the Express** (1983, Hudson Soft; publicado para ZX Spectrum por Sinclair Research). Este juego es un **homenaje no oficial**; no se copiaron sprites, mapa de tiles, código, música ni textos de ninguna versión de 1983.
- **Trenes Argentinos Operaciones**, **Ferrocarril General Roca** y el **Ramal Constitución – Mar del Plata – Miramar** se mencionan como contexto histórico/geográfico. No se usan logotipos oficiales; la librea celeste, blanca y dorada es una interpretación estilizada original.
- Nombres de estaciones y datos de la traza (Constitución, Temperley, Brandsen, Chascomús, Lezama, Castelli, Sevigné, Dolores, General Guido, Maipú, Las Armas, Pirán, Vidal, Vivoratá, Mar del Plata) provienen de información pública del ramal y se usan con fines de ambientación.

## Fuentes consultadas

Investigación y assets (sin copia de contenido no licenciado):

- Wikipedia (en): *Stop the Express* — https://en.wikipedia.org/wiki/Stop_the_Express
- Wikipedia (es): *Ferrocarril General Roca* y *Ramal ferroviario Constitución-Mar del Plata-Miramar*
- FRGCB — *Stop the Express (Hudson Soft, 1983)* — http://frgcb.blogspot.com/2023/07/stop-express-hudson-soft-1983.html
- El Mundo del Spectrum — *Stop the Express (1983) Hudson Soft* — https://www.elmundodelspectrum.com/stop-the-express-1983-hudson-soft
- Spectrum Computing — ficha y reseñas de *Stop the Express* — https://spectrumcomputing.co.uk/zxsr.php?id=4916
- Argentina.gob.ar — comunicados sobre servicios de larga distancia Constitución–Mar del Plata
- Incompetech / Kevin MacLeod — catálogo y fichas por ISRC — https://incompetech.com/music/royalty-free/
- Free Music Archive — *Torchlight Tango Main Theme* de Jesse Spillane, álbum *The Laundry Cycle* — https://freemusicarchive.org/music/Jesse_Spillane/The_Laundry_Cycle/Jesse_Spillane_-_The_Laundry_Cycle_-_04_Torchlight_Tango_Main_Theme/
- Creative Commons — CC BY 4.0 — https://creativecommons.org/licenses/by/4.0/
- Documentación de Three.js r187 — https://threejs.org/docs/
- `pixelfx` README y catálogo — https://github.com/patch-gg/pixelfx
