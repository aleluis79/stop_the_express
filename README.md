# STOP THE EXPRESS · Expreso del Roca

Arcade 3D side-scroller para navegador inspirado en **Stop the Express** (Hudson Soft, 1983), reimaginado en el **Servicio 305** de larga distancia entre **Plaza Constitución (Buenos Aires)** y **Mar del Plata**, por la traza del **Ramal Constitución – Mar del Plata – Miramar** del **Ferrocarril General Roca** (operado por Trenes Argentinos Operaciones).

![STOP THE EXPRESS: Expreso del Roca — menú principal](docs/screenshots/01-menu.png)

> Proyecto original y no oficial. No usa código, sprites, música ni gráficos del juego de 1983: el arte 3D, las texturas, la interfaz y los efectos de sonido son originales y generados por código; la banda sonora son 8 grabaciones reales con licencia **CC BY 4.0** (Kevin MacLeod y Jesse Spillane), acreditadas en [CREDITS.md](CREDITS.md).

---

## La idea

Los **Rojos** (villanos de tupé rojo, como en el arcade original) tomaron el expreso de las 14:17 y no piensan frenarlo en Dolores. Sos **el guarda**: te bajan en el **coche 10** y tenés que atravesar **10 coches por el techo**, entrar por la escotilla, cruzar **10 vagones interiores** y llegar a la **locomotora** para agarrar la llave dorada y tirar del freno de emergencia antes de que el tren se pase de largo en Mar del Plata.

Es una variante con identidad argentina que conserva y amplía las reglas del original:

| Original (1983) | Expreso del Roca |
|---|---|
| 10 coches por el techo, 10 por dentro, locomotora | Idéntica estructura, con checkpoints por coche y transiciones cinematográficas |
| Rojo con tupé, cuchillos, puentes bajos | Rojos con tupé, **tuercas** altas/bajas, **puentes que cruzan el tren** con cartel de aviso y “¡AGACHATE!”, persecuciones desde atrás |
| Pájaros que se atrapan y se lanzan | **Chimangos**: atrapalos con `E` y lanzalos con `E`; despejan hasta dos Rojos |
| Argollas colgantes y fantasmas | **Argollas** (`C` para colgarse) y **espectros rojos** que cuidan las argollas: si te tocan colgado, te tiran |
| Llave, perno saltarín y freno | **Cabina de la locomotora** con perno rebotando, llave dorada y palanca de freno roja |
| Puntaje arcade | **Combo hasta x5**, choripanes, mates que curan, bonus por tiempo y por servicio sin rasguños, **7 medallas** y récords por dificultad |
| — | **3 dificultades**, **servicios encadenados** (306, 307…), calidad gráfica configurable, táctil, guardado local |

---

## Cómo se juega

**Objetivo:** llegá a la locomotora, esquivá el perno, agarrá la llave dorada de un salto y pulsá `E` junto al freno rojo.

### Controles

| Acción | Teclado | Táctil | Joystick |
|---|---|---|---|
| Moverte | `←` `→` o `A` `D` | ◀ ▶ | palanca / D-pad |
| Saltar (mantené para saltar más alto) | `Espacio`, `W` o `↑` | **SALTAR** | `A` |
| Agacharte / soltarte de la argolla | `S` o `↓` | **AGACHAR** | abajo / `B` |
| Acción contextual | `E`, `J` o `X` | **ACCIÓN** | `X` / `B` |
| Colgarse de la argolla (vagones) | `C` | **ACCIÓN** | `X` / `B` |
| Pausa | `Esc` o `P` | botón ⏸ | — |

`E` es contextual y prioriza lo urgente:

1. Si hay un Rojo a distancia de patada → **patada** (aunque lleves un chimango o pase un ave).
2. Si llevás un chimango → **lanzarlo** por el techo o el vagón.
3. Si un chimango pasa cerca → **atraparlo**.
4. En la locomotora, junto al freno y con la llave → **frenar el tren**.

En los vagones, `C` junto a una argolla cuelga al guarda (en táctil y joystick el botón de acción mantiene esa función).

### Reglas de supervivencia

- **Rojos:** los que están adelante te tiran tuercas y los que aparecen atrás te persiguen. Se pueden **patear** (`E`), **pisar desde arriba** o despejar con un **chimango**. Las tuercas **bajas se saltan**; las **altas se esquivan agachándose**.
- **Puentes bajos (techos):** los puentes cruzan por encima del tren. Cuando pase el cartel de aviso amarillo y negro **¡PUENTE BAJO!**, mantené `S` hasta que el puente termine de pasar; el HUD también avisa con un aviso sonoro. Mientras el puente se aproxima o pasa, los Rojos no disparan (no hay trampas imposibles).
- **Argollas y espectros (vagones):** `C` cerca de una argolla te cuelga: los Rojos pasan por abajo y sus tuercas no te lastiman. Los espectros rojos patrullan las argollas y son la única amenaza mientras estás colgado; si tocás uno, te sueltan y perdés una vida. Correr y saltar en el piso es seguro frente a ellos.
- **Carritos de café:** se saltan de un salto; el nivel garantiza que dos carritos del mismo coche nunca queden demasiado juntos.
- **Choripanes (+puntos) y mates (curan una vida):** suben el combo. El multiplicador llega a **x5**; al alcanzarlo se dispara la tarjeta pixel-art de combo.
- **Cabina final:** el perno rebota mientras patrulla entre el acceso y la palanca. Podés esquivarlo por timing o aguantar un golpe con la invulnerabilidad y llegar al freno.

### Dificultades

| Dificultad | Vidas | Rojos | Espectros | Notas |
|---|---:|---|---|---|
| **Aprendiz** | 5 | Menos y más lentos | Solo en los últimos vagones | Ideal para aprender recorrido y controles |
| **Guarda** | 3 | Servicio estándar | 1 por vagón | La experiencia calibrada como el clásico |
| **Sin frenos** | 3 | Más rápidos y numerosos | 2 en los últimos 5 vagones | Invulnerabilidad reducida, más carritos y refuerzos; para expertos |

Al ganar, **Siguiente servicio** encadena el 306, 307… conservando puntaje y estadísticas, con un nivel nuevo y más presión. Los récords, medallas y ajustes se guardan en `localStorage` (`ste-roca-save-v1`).

---

## Capturas

| Menú (tren en marcha) | Techos: cartel de aviso de puente |
|---|---|
| ![Menú principal con el tren en movimiento](docs/screenshots/01-menu.png) | ![Techos: cartel amarillo ¡PUENTE BAJO! pasando antes que el puente](docs/screenshots/02-techos.png) |
| **Puente pasando sobre el tren** | **Interior** |
| ![El guarda agachado mientras el puente cruza por encima del tren](docs/screenshots/09-puente.png) | ![Interior: Pullman, argollas y espectro](docs/screenshots/03-interior.png) |
| **Locomotora** | **Victoria** |
| ![Cabina de la locomotora y cartel de Mar del Plata](docs/screenshots/04-locomotora.png) | ![Pantalla de victoria con medallas](docs/screenshots/05-victoria.png) |

Más imágenes en [`docs/screenshots/`](docs/screenshots): manual, móvil horizontal y móvil vertical, y el puente cruzando el tren (`09-puente.png`).

---

## Cómo correrlo

### Demo online

La demo se publica automáticamente en **GitHub Pages** al pushear a `main`:

**https://aleluis79.github.io/stop_the_express/**

El workflow [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) instala dependencias, corre los tests, compila `dist/` y lo despliega. El repositorio debe tener **Settings → Pages → Build and deployment → Source: GitHub Actions** habilitado; si no lo está, el workflow lo avisa y no falla, y se publica al reejecutarlo.

### En local

Requisitos: **Node.js 22+** (probado con Node 26.12) y **pnpm 12**. Se recomienda Chrome/Edge/Firefox actualizados con aceleración por hardware.

```bash
pnpm install
pnpm dev          # http://127.0.0.1:5173
```

Build de producción y vista previa local:

```bash
pnpm build        # genera dist/
pnpm preview      # sirve dist/ en http://127.0.0.1:4174
```

El build usa rutas relativas (`base: './'`), así que `dist/` se puede publicar en cualquier subcarpeta de un hosting estático. No abras `index.html` con `file://`: los módulos ES necesitan HTTP.

### Opciones y accesibilidad

- **Música / efectos** con sliders (se aplican en vivo y se guardan).
- **Reducir sacudida de cámara** y **reducir destellos**; también se respeta `prefers-reduced-motion`.
- **Pantalla completa:** opción en Ajustes o atajo `F` (se sincroniza si salís con `Esc`).
- **Calidad gráfica:** Automática, Alta (bloom + sombras 2048) o Rendimiento (sin bloom, sombras 1024, pixel ratio 1).
- Objetivos táctiles grandes, foco visible, modales con `Esc`, etiquetas ARIA y leyendas contextuales en el HUD.
- La pausa se activa con `Esc`/`P`, con el botón del HUD, o automáticamente al perder foco o cambiar de pestaña.

---

## Qué hay por dentro

- **Motor:** [Three.js r187](https://threejs.org/) (WebGL2) con `EffectComposer`, `UnrealBloomPass`, `OutputPass`, sombras direccionales PCF y un cielo procedural por shader (sol/luna, estrellas, nubes y degradados que evolucionan de la tarde dorada al anochecer costero).
- **Escena:** tren de 10 coches + locomotora + coche observación trasero, construidos con geometrías primitivas y texturas `CanvasTexture` generadas en código (livery celeste/azul/dorado, ventanillas emisivas que se encienden de noche, silos, molinos, vacas, palmeras, skyline y cartel luminoso de **MAR DEL PLATA**).
- **Tren siempre en movimiento, cámara estable:** el paisaje es un mundo infinito de capas periódicas (campos, durmientes, vías, alambrados, postes y cables, árboles, álamos, trigo, estancias, molinos, vacas, casas, edificios, palmeras y carteles de estación) que se envuelve alrededor de la cámara y **desfila hacia la derecha mientras el tren avanza** (la locomotora apunta a la izquierda). Corre a 14 u/s en juego y 12,5 u/s en el menú; si el guarda se queda quieto el fondo sigue pasando, y al correr hacia la locomotora se suma su velocidad. Al tirar del freno de emergencia el escenario desacelera hasta detenerse. Las ruedas giran a la velocidad del suelo (las gigantes de la cabina también), el balasto se desplaza, las argollas del interior se balancean y los carteles de estación que pasan muestran siempre la misma «Próxima estación» que el HUD. **La cámara no sube ni baja mientras el tren viaja:** se eliminó el vaivén continuo para que todo el movimiento venga del paisaje; solo quedan las sacudidas breves de impacto, atenuadas por «Reducir sacudida». El paisaje cambia por tramo: pampa soleada en los techos, arrabal al atardecer en los vagones y ciudad costera nocturna en la locomotora.
- **Puentes que pasan por encima del tren:** los puentes bajos de los techos ya no son estructuras fijas al tren. Son objetos del mundo que viajan con el escenario y cruzan sobre los coches cada pocos segundos (período y anticipación ajustados por dificultad y ronda). Cada puente lleva su cartel «¡AGACHATE!» y, antes que él, pasa un **cartel de aviso** amarillo y negro («¡PUENTE BAJO! · AGACHATE · VIENE EL PUENTE») montado en dos postes; además el HUD avisa «¡Viene un puente!» con un aviso sonoro y luego «¡Puente bajo!». Mientras un puente se aproxima o pasa, los Rojos retienen el fuego (incluso cancelan un amague en curso y se limpian las tuercas que estaban en vuelo), así que el puente siempre se resuelve agachándose con `S`.
- **Interior:** vagones en corte transversal con asientos instanciados, equipaje, mármol, ventanas con atardecer, iluminación cálida y carteles de coche. El corte continúa detrás de la posición inicial del guarda (tramo trasero del coche 01 con piso, pared, ventanas, equipaje y butacas), así que el jugador siempre queda dentro del tren aunque retroceda hasta el tope.
- **Cabina:** cuadro de instrumentos, palanca de freno animada, ruedas motrices gigantes con biela sincronizadas con la marcha, parabrisas nocturno, perno, llave y cartel de destino.
- **Simulación determinista:** `GameSim` no conoce Three.js ni el DOM; corre a paso fijo de 1/60 s y es testeable en Node.
- **Música con licencia (MP3 reales):** 8 pistas CC BY 4.0 — tango, comparsa, merengue, latin pop y un tema de rock electrónico — de Kevin MacLeod (incompetech.com) y Jesse Spillane (Free Music Archive). Están recortadas, con fundidos y normalizadas a ~−16 LUFS; cada modo tiene una playlist que rota entre servicios, con crossfades de 2 s entre pistas y entre etapas. La pausa detiene el deck y lo reanuda en el mismo punto. Se descargan de a una cuando suenan (carga inicial cero) y suman ~22 MB en `public/audio/music/`.

  | Modo | Playlist (rotativa) |
  |---|---|
  | Menú | Del Rio Bravo → Tango de Manzana |
  | Techos | Tango de Manzana → No Frills Comparsa → Del Rio Bravo |
  | Vagones | Notanico Merengue → Wepa → No Frills Comparsa |
  | Locomotora | Torchlight Tango Main Theme → Wepa |
  | Victoria | Peppy Pepe → No Frills Comparsa |
  | Game over | Duet Musette (en loop) |

- **SFX sintetizados:** ~25 efectos originales de Web Audio (sin archivos): saltos, patadas, impactos, tuercas, chimango, argollas, espectros, carritos, freno, bocina, fanfarrias y UI.
- **`pixelfx`:** seis efectos pixel-art (MIT) se dibujan en dos overlays de canvas 2D sobre el WebGL: `collect-burst`, `crit-hit`, `hit-spark`, `combo-counter` (solo x5), `confetti` y `pixel-dissolve` para las transiciones de etapa.
- **Assets de audio y licencias:** ver [CREDITS.md](CREDITS.md) (música CC BY 4.0 de Kevin MacLeod y Jesse Spillane; código, arte procedural y SFX bajo MIT).
- **Persistencia:** módulo `save.js` tolerante a JSON corrupto, con migración de valores parciales y almacenamiento inyectable para tests.

### Estructura

```text
index.html                     marcado de HUD, menús, modales y controles táctiles
src/main.js                    orquestador: bucle, input, HUD, pantallas, audio, feedback
src/styles/main.css            sistema visual completo + responsive + accesibilidad
src/game/
  constants.js                 escala, física, dificultades, estaciones, medallas
  rng.js                       PRNG determinista (mulberry32)
  level.js                     generador de los 3 tramos (techos, interior, cabina)
  sim.js                       simulación pura: física, combate, IA, reglas, puntaje
  scoring.js                   formato, grados, medallas, estaciones
  save.js                      localStorage versionado
  input.js                     teclado, táctil y gamepad
  music.js                     catálogo de pistas CC BY, playlists y resolución de URLs
  music-player.js              reproductor de 2 decks: crossfade, rotación, pausa y fallback
  audio.js                     AudioEngine: buses Web Audio, MP3 + SFX sintetizados
src/render/
  world.js                     GameView: renderer, cámara, cielo, luces, stages, sync, viaje
  travel.js                    matemática pura del escenario viajero (wrap, capas, velocidades)
  models.js                    tren, héroes, Rojos, chimango, pickups, cabina, props
  backdrop.js                  capas periódicas pampa/arrabal/ciudad, carteles y cielo
  textures.js                  todas las texturas Canvas generadas por código
  fx.js                        capa de efectos pixelfx (480×270 + transición 320×180)
public/audio/music/            8 pistas MP3 CC BY 4.0 + CREDITS.txt
tests/unit/                    98 tests Vitest (8 archivos)
tests/e2e/playtest.mjs         playtest Playwright (78 checks) + autopilot
tests/e2e/smoke-preview.mjs    smoke del build de producción (9 checks)
docs/screenshots/              capturas para documentación
```

### Decisiones de diseño y fairness

- **Un proyectil a la vez:** los Rojos solo inician un tiro si no hay otro proyectil entrante, si el jugador no está en el aire y si no viene un puente encima; además hay una ventana mínima entre lanzamientos. Un salto o una agachada siempre alcanzan para responder.
- **Puentes anunciados y limpios:** el cartel de aviso y el HUD anticipan cada puente; durante su ventana de paso los Rojos no disparan, se cancela cualquier amague y se retiran las tuercas en vuelo. Así nunca hay que elegir entre saltar una tuerca y agacharse bajo el puente.
- **`E` prioriza patada** en rango de cuerpo, aunque lleves un chimango o pase un ave, para que el botón nunca te traicione en el momento crítico.
- **Los espectros solo lastiman colgados:** saltar carritos o esquivar tuercas no debe castigarse con muerte aleatoria; el riesgo de la argolla es intencional y legible.
- **Carritos espaciados 6.4 u:** un salto completo (6.1 u de alcance) siempre permite limpiar uno y aterrizar antes del siguiente.
- **Saltar con `S` mantenido** no aplica fast-fall mientras el salto está en curso; el salto móvil es siempre intencional.
- **Checkpoints por coche** en los techos y reaparición con invulnerabilidad; los proyectiles se limpian al reaparecer.

---

## Tests y evidencia

```bash
pnpm test          # 98 tests unitarios (Vitest, Node)
pnpm test:e2e      # 78 checks de navegador (Playwright + Chrome con GL por hardware)
pnpm test:preview  # build + 9 checks sobre el bundle de producción
```

### Unitarios — 98/98 ✅

Cubren: RNG determinista, generación de niveles (10+10 coches, saltos posibles, puentes y carritos alcanzables, presión creciente por dificultad/ronda, llave dentro del patrullaje y freno fuera), física del jugador (salto variable, coyote/buffer, agacharse, salto con `S` mantenido), huecos y checkpoints, puentes, patadas, pisotones, prioridad de `E` (Rojo vs. chimango) y `C` para argollas, captura/liberación de chimangos, tuercas altas/bajas, invulnerabilidad, combos y multiplicador, mates, argollas y espectros, carritos, cabina final (llave, freno, perno), bonus, medallas, `nextService`, determinismo, guardado y mapeo de input. **Escenario viajero y puentes:** módulo positivo, cantidad de copias por capa, cobertura continua de la ventana de cámara a lo largo de 60 s simulados, desplazamiento en +x al acumular viaje, salto de wrap equivalente a un período, conservación de la posición mundial al mover la cámara y velocidades por estado (menú, juego, game over, victoria). **Puentes viajeros:** reloj de puentes y avance con la velocidad del tren, posición relativa del puente y de su cartel de aviso, daño a pie firme vs. agachado, ciclo de aviso/peligro que se limpia tras pasar, retención y cancelación de disparos enemigos con limpieza de tuercas en vuelo, ajuste por dificultad y ronda, reinicio del reloj en un nuevo servicio y congelamiento al ganar o perder. **Música:** catálogo de 8 pistas con metadatos de atribución y archivos reales presentes, playlists por modo, resolución de URLs con `base` relativa, arranque en el primer gesto, no-op en llamadas duplicadas, crossfade al cambiar de etapa, rotación por playlist, continuación sin reinicio de una pista compartida, salto automático cerca del final, loop de pista única, pausa/reanudación exacta, fallback ante errores de medios y hasta un test de integración de `AudioEngine` con un `AudioContext` simulado.

### E2E — 78/78 ✅ (Chrome + ANGLE/GL, GPU NVIDIA RTX 5060, 1440×900)

El script `tests/e2e/playtest.mjs` levanta su propio servidor Vite y prueba:

- Apertura del menú, título, tres dificultades, escena WebGL avanzando.
- Modales de **Cómo jugar**, **Opciones** (sliders, toggles, calidad y persistencia) y **Récords**; cierre con `Esc` y restauración de foco.
- Selector de dificultad y persistencia.
- Inicio real con clic, **teclado real**: correr, saltar (altura variable), agacharse, pausa con `Esc`, congelamiento del tiempo, reanudación y reinicio desde pausa.
- **Tren en movimiento:** en el menú y con el jugador quieto en los techos se verifica que el viaje acumulado (`runtime.travel`), la velocidad, las capas de escenario, las ruedas y el desplazamiento del balasto avanzan aunque el guarda no toque ninguna tecla; los carteles de estación están activos; y tras ganar, con el freno de emergencia puesto, el escenario desacelera hasta detenerse.
- **Cámara estable y puentes anunciados:** con el jugador quieto se comprueba que la altura de cámara no varíe más de 0,02 unidades en 420 ms (sin vaivén vertical); al acercarse un puente se verifica el estado de aviso, la capa viajera que contiene puente + cartel, la diferencia exacta de anticipación del cartel y el texto del HUD. El autopilot cruza todos los puentes del servicio agachándose cuando corresponde.
- **Fondo del vagón (etapa interior):** se comprueba que el corte transversal continúe detrás de la posición inicial del jugador (piso y pared trasera se extienden más allá del máximo accesible hacia atrás, `x = 2.4`, más el ancho que abarca la cámara), para que el guarda nunca quede dibujado fuera del tren.
- **Música real en navegador:** el primer gesto desbloquea el audio y arranca el MP3 del menú; al empezar el servicio se hace crossfade a *Tango de Manzana* y se comprueba que `currentTime` avanza, `readyState ≥ 2` y no hay errores de medios; la pausa congela el deck y al reanudar sigue en el mismo punto; un registrador en página verifica el recorrido de playlists techos → vagones → locomotora → victoria (*Tango de Manzana* → *Notanico Merengue* → *Torchlight Tango* → *Peppy Pepe*); el segundo servicio rota a *No Frills Comparsa*; volver al menú cambia a *Tango de Manzana*; el game over usa *Duet Musette* en loop; el inicio táctil también desbloquea la música. Cualquier respuesta HTTP ≥ 400 de un MP3 hace fallar la suite.
- **Autopilot completo** (mismos `KeyboardEvent` que usa `InputController`, sin mutar estado): recorre techos → interior → locomotora, gana en **Guarda**, obtiene medallas y récord. El autopilot también se validó manualmente en **Aprendiz**.
- Overlay de victoria, total coherente con la simulación, persistencia en `localStorage` (récord, tiempo, servicios, medallas, stats).
- Bucle **Siguiente servicio**: ronda 2, Servicio 306, puntaje conservado, nivel nuevo, HUD y escenario reconstruidos; regreso al andén y récords actualizados.
- **Game over real** corriendo sin saltar ni agacharse (cae en un hueco y luego lo embisten los puentes), tarjeta de fin, récord intacto, **Reintentar** limpio y registro único del intento.
- Portátil 1024×600: menú y pausa dentro del viewport.
- **Móvil horizontal 844×390** con táctil: modo táctil, menú dejando ver la escena, controles visibles, ◀ mantenido, SALTAR, pausa y ajuste del card.
- **Móvil vertical 390×844**: sin overflow horizontal, HUD sin solapamientos, controles táctiles, sugerencia de rotación y uso combinado de botones.
- Cero errores de página o de consola en todos los flujos.

Salidas: `tests/e2e/artifacts/` (`report.json` y capturas `01`–`20`). Esa carpeta está en `.gitignore`; las capturas curadas para documentación viven en `docs/screenshots/`.

### Producción — 9/9 ✅

`pnpm test:preview` compila y sirve `dist/` con `vite preview`: verifica que el bundle arranca sin el hook de desarrollo (`window.__STE__` no existe en producción), título/botón, inicio de partida, HUD, entrada de teclado real, pausa, regreso al menú y cero errores/404. Además, instrumentando el constructor estándar `Audio` desde el test (sin hooks en la app), comprueba que el bundle pide el MP3 de techos con HTTP 200 (`audio/mpeg`) y que el elemento realmente avanza (`currentTime > 0.3`, `readyState ≥ 2`, `paused === false`).

### Notas de rendimiento y entorno

- En la máquina de prueba (RTX 5060) el juego corre a ~60 fps en 1440×900 con calidad Alta. El render por software (SwiftShader) es mucho más lento; si tu entorno no expone GL por hardware, podés forzar `STE_SOFTWARE=1 pnpm test:e2e` (tarda más) o usar calidad **Rendimiento**.
- El autopilot es una herramienta de verificación, no una medida de dificultad humana. **Sin frenos** está pensada como el desafío experto y no está incluida en el recorrido automático del E2E.

---

## Licencias y créditos

Código, arte procedural, interfaz, textos y efectos de sonido sintetizados de este proyecto: **MIT** (ver [LICENSE](LICENSE)). Las **8 pistas de música** son grabaciones de terceros bajo **CC BY 4.0**, editadas (recorte, fundidos y normalización de sonoridad) para este juego; se acreditan en la interfaz, en `public/audio/music/CREDITS.txt` y en [CREDITS.md](CREDITS.md):

- **Música — Kevin MacLeod** (incompetech.com), CC BY 4.0: *Del Rio Bravo*, *Tango de Manzana*, *No Frills Comparsa*, *Notanico Merengue*, *Wepa*, *Peppy Pepe*, *Duet Musette*.
- **Música — Jesse Spillane** (Free Music Archive, álbum *The Laundry Cycle*), CC BY 4.0: *Torchlight Tango Main Theme*.
- **Three.js** r187 — MIT.
- **pixelfx** 0.3.1 (patch-gg) — MIT; efectos usados sin modificar desde el paquete npm.
- **Bungee** (David Jonathan Ross) y **Archivo** (Omnibus-Type) vía `@fontsource` — SIL OFL 1.1.
- **Vite**, **Vitest** — MIT; **Playwright** — Apache-2.0 (solo desarrollo).

**Stop the Express** (1983) fue creado por Hudson Soft y publicado para Sharp X1/SMC-777, ZX Spectrum, Commodore 64 y MSX. Este proyecto es un homenaje no oficial y no está afiliado a Hudson Soft, Sinclair Research, Konami, Trenes Argentinos Operaciones ni al Estado Nacional. Las marcas y denominaciones mencionadas pertenecen a sus titulares; se usan solo con fines descriptivos y de ambientación. No se distribuye ningún asset original de 1983 ni logotipos oficiales.

### Fuentes de investigación

- Wikipedia: *Stop the Express* y *Ferrocarril General Roca* / *Ramal ferroviario Constitución-Mar del Plata-Miramar*.
- FRGCB, *Stop the Express (Hudson Soft, 1983)* — análisis comparativo de versiones y mecánicas.
- El Mundo del Spectrum, *Stop the Express (1983) Hudson Soft*; Spectrum Computing (reseñas de la versión ZX).
- Argentina.gob.ar y Trenes Argentinos: servicios y paradas de larga distancia a Mar del Plata (Brandsen, Lezama, Castelli, Sevigné, Dolores, Guido, Maipú, Las Armas, Pirán, Vidal, Vivoratá).
- Documentación de Three.js r187 y del paquete `pixelfx` instalado.
- Incompetech / Kevin MacLeod (catálogo y fichas con ISRC de cada pieza) y Free Music Archive (ficha de *Torchlight Tango Main Theme* de Jesse Spillane, CC BY 4.0).
