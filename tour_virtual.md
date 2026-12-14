# Tour Virtual — Especificación del proyecto

> Web local para crear y ver **tours virtuales inmobiliarios** y **caminar por la casa** en PC y en móvil.
> Al crear un proyecto se elige entre dos modos:
>
> - 📷 **Modo FOTOS (2.5D)**: fotos normales de móvil (no 360º) unidas con un efecto de "caminar" (zoom focal y fundido).
> - 🎥 **Modo VÍDEO (3D)**: se graba un vídeo recorriendo la casa, se convierte en un modelo 3D (Gaussian Splatting) y se camina libremente por él.
>
> Ambos modos comparten el editor, el plano/minimapa, los puntos de información, la narración por voz con IA y el tour automático.

---

## 0. Reglas para el agente (LEER ANTES DE HACER NADA)

1. **Nunca construyas el proyecto de golpe.** Se trabaja **una sola fase cada vez**, en el orden de la sección 9.
2. **Antes de empezar cada fase**, aunque el prompt ya esté escrito:
   - Lee este archivo entero, sobre todo la sección **10. Progreso** y las **Notas del agente**.
   - Si hay algo ambiguo, una decisión de diseño abierta o varias formas razonables de hacerlo, **haz a Christian todas las preguntas necesarias y espera a que responda**. Si no hace falta preguntar nada, dilo explícitamente («No tengo preguntas, empiezo») y espera su OK.
   - Desglosa la fase en tareas en **«Tareas de la fase actual»**.
3. **Al terminar cada fase**: arranca el servidor, comprueba que `tsc --noEmit` y el lint (`next lint`, o `eslint .` si la versión de Next ya no lo incluye) pasan sin errores, explica cómo validarla (sección 9, columna «Cómo validar»), marca la fase como ✅ y **para**. No pases a la siguiente hasta que Christian la marque como 🟢.
4. No adelantes funcionalidades de fases futuras ni de la lista «Ideas futuras» (sección 11).
5. Anota en **Notas del agente** las decisiones, los problemas, los comandos útiles y las versiones de las librerías.
6. Cuando Christian valide una fase (🟢), haz **commit en git** con el nombre de la fase (por ejemp
lo, `Fase 2 · Editor de fotos + caminar`).
7. Al cerrar cada fase, mueve sus tareas de **«Tareas de la fase actual»** al apartado **«Historial»** de la sección 10 (resumidas) y deja «Tareas de la fase actual» vacío.

---

## 1. Requisitos definidos

| Tema | Decisión |
|---|---|
| Usuario | Solo Christian. **Sin login, nunca.** |
| Entorno | **Solo local**: PC, con acceso desde el móvil por la WiFi de casa (IP local). Sin despliegue. |
| Modos de tour | **FOTOS (2.5D)** y **VÍDEO (3D Gaussian Splatting)**, elegidos al crear el proyecto. El modo no se cambia después. |
| Orden de construcción | Primero el modo FOTOS completo y después el modo VÍDEO 3D. |
| Extras en la V1 | Tour automático (Autopilot), plano interactivo (minimapa), puntos de información y narración por voz con IA por estancia. |
| Estilo visual | Limpio, blanco, claro, luminoso y muy intuitivo. *Mobile-first.* |
| Ideas futuras | Antes/Después, QR, enlace público/embed y las demás de la sección 11 (no se hacen en la V1). |

---

## 2. Flujo de trabajo por modo

### 📷 Modo FOTOS (2.5D)

```
[Móvil] hacer fotos normales de cada estancia
   ──► [Editor] subir fotos, ordenarlas y ponerles nombre (Salón, Cocina...)
   ──► [Editor] clic sobre la foto: flechas de paso, puntos de info, narración
   ──► [Editor] subir plano y situar cada estancia en él
   ──► [Visor] caminar foto a foto con efecto zoom y fundido, minimapa, voz y Autopilot
```

**Consejos de foto**: en horizontal, a la altura de los ojos (~1,6 m), con todas las luces encendidas y las puertas abiertas. Desde la puerta de cada estancia, mirando hacia la siguiente, para que las flechas tengan sentido.

### 🎥 Modo VÍDEO (3D)

```
[Móvil] grabar vídeo o escanear con Scaniverse ──► el splat se genera en el móvil ──► exportar .spz/.ply
   ──► [SuperSplat] limpiar, recortar, nivelar el suelo y poner la escala real ──► exportar .spz
   ──► [Editor] subir el .spz y el plano ──► calibrar, zona navegable, estancias, puntos de info, narración
   ──► [Visor] caminar libremente en 3D (PC / móvil), minimapa, voz y Autopilot
```

La reconstrucción 3D **no** se hace en nuestra app (necesitaría una GPU NVIDIA y COLMAP). Se hace fuera:

| Herramienta | Uso | Coste |
|---|---|---|
| **Scaniverse** (iOS/Android) | Captura y genera el splat en el propio móvil. Exporta PLY/SPZ | Gratis |
| **SuperSplat** (superspl.at/editor) | Limpiar el ruido, recortar el exterior, nivelar el suelo y exportar | Gratis, en el navegador |
| Postshot / KIRI / Polycam | Más calidad (alternativas) | De pago para exportar |
| LichtFeld Studio / Nerfstudio | Entrenarlo tú mismo en local | Gratis, necesitas GPU NVIDIA |

**Consejos de captura**: grabar despacio, con todas las luces encendidas y las puertas abiertas, en un recorrido continuo por cada estancia. Evitar espejos y cristales en primer plano. Mejor una captura por planta.

---

## 3. Stack técnico

| Capa | Tecnología | Por qué |
|---|---|---|
| App (front y back) | **Next.js (App Router) + TypeScript strict** | Un solo proyecto: páginas y API Routes juntas |
| Estilos e iconos | **Tailwind CSS + Lucide Icons** | Diseño limpio y rápido de iterar |
| Base de datos | **SQLite + Prisma** (≥ 6.2, con soporte de `Json` en SQLite) | Cero instalación. Se puede pasar a Postgres cambiando el `provider` |
| Validación | **Zod** | Valida los JSON (polígonos, posiciones…) en las API Routes |
| Archivos | Carpeta **`storage/`** fuera de `public/`, servida por `/api/files/[...path]` | `public/` no sirve bien archivos subidos en tiempo de ejecución. Los `.spz` pesan entre 20 y 150 MB |
| Procesado de imágenes | **sharp** | Corrige la orientación EXIF, reduce el tamaño, convierte a WebP y genera miniaturas (ver Fase 2) |
| Visor FOTOS | CSS transforms + `requestAnimationFrame` | Sin librerías: zoom focal, fundido y Ken Burns |
| Visor 3D | **Three.js + Spark (`@sparkjsdev/spark`)** | Renderer de Gaussian Splatting para Three.js (World Labs, MIT). Lee PLY, SPZ, SPLAT, KSPLAT y SOG, y funciona en móvil. Se carga solo en el cliente (`dynamic(..., { ssr: false })`) |
| Joystick móvil (3D) | **nipplejs** | Mínimo y probado |
| Voz IA | **Web Speech API** (gratis, `es-ES`) y, opcionalmente, **TTS en servidor** (OpenAI / ElevenLabs) que genera un MP3 cacheado | Primero a coste cero; después, voz de calidad. La API key va en `.env.local` |
| Acceso móvil | `next dev -H 0.0.0.0`, y la consola muestra la URL con la IP local. Configurar **`allowedDevOrigins`** en `next.config` con la IP local | Probar en el móvil por la WiFi. Sin `allowedDevOrigins`, la recarga en caliente y algunos recursos fallan en el móvil |
| HTTPS (opcional) | `next dev --experimental-https` | Solo hace falta para el giroscopio en iPhone (iOS solo permite DeviceOrientation con HTTPS) |

---

## 4. Estructura del repo

```
tour-virtual/
├── tour_virtual.md              # este documento (se actualiza el progreso)
├── .env.local                   # OPENAI_API_KEY / ELEVENLABS_API_KEY (opcional)
├── prisma/
│   ├── schema.prisma
│   └── dev.db
├── storage/                     # archivos subidos (en .gitignore)
│   └── tours/<slug>/{photos,plan,splat,tts,hotspots}/
└── src/
    ├── app/
    │   ├── page.tsx                         # Home: lista de proyectos
    │   ├── tours/new/page.tsx               # Crear proyecto → elegir FOTOS o VÍDEO
    │   ├── editor/[slug]/page.tsx           # Editor (según el modo)
    │   ├── tour/[slug]/page.tsx             # Visor
    │   └── api/
    │       ├── tours/route.ts               # GET lista / POST crear
    │       ├── tours/[slug]/route.ts        # GET completo / PATCH / DELETE
    │       ├── tours/[slug]/rooms/...       # CRUD de estancias
    │       ├── tours/[slug]/hotspots/...    # CRUD de puntos de info
    │       ├── tours/[slug]/upload/route.ts # subida en streaming a storage/
    │       ├── rooms/[id]/tts/route.ts      # genera el MP3 de narración
    │       └── files/[...path]/route.ts     # sirve storage/ (con soporte de Range)
    ├── lib/
    │   ├── db.ts                # cliente Prisma (singleton)
    │   ├── storage.ts           # guardar/borrar archivos y rutas seguras
    │   ├── schemas.ts           # esquemas Zod
    │   ├── imageCoords.ts       # imageToScreen / screenToImage (compartido por el editor y el visor)
    │   └── types.ts             # Tour, Room, NavLink, InfoHotspot...
    ├── components/
    │   ├── ui/                  # botones, modales, bottom-sheet, toasts
    │   ├── shared/
    │   │   ├── Minimap.tsx      # minimapa (los dos modos)
    │   │   ├── InfoCard.tsx     # tarjeta de punto de info
    │   │   ├── RoomLabel.tsx    # rótulo «Cocina»
    │   │   └── AutopilotBar.tsx # Play/Pausa
    │   ├── photo/               # 📷 modo FOTOS
    │   │   ├── PhotoViewer.tsx  # zoom focal + crossfade
    │   │   ├── RoomStrip.tsx    # tira de miniaturas
    │   │   └── PhotoEditor.tsx  # colocar flechas e info en (x%, y%)
    │   └── splat/               # 🎥 modo VÍDEO 3D
    │       ├── scene.ts         # renderer, cámara, SparkRenderer, carga del splat
    │       ├── controls.ts      # WASD + ratón / joystick + arrastre táctil
    │       ├── bounds.ts        # colisión 2D con el polígono navegable
    │       ├── hotspots3d.ts    # marcadores 3D
    │       ├── calibrate.ts     # alinear el plano 2D con el mundo 3D
    │       ├── SplatViewer.tsx
    │       └── SplatEditor.tsx
    └── features/
        ├── narrator.ts          # voz: MP3 si existe y, si no, Web Speech
        └── autopilot.ts         # máquina de estados del tour automático
```

---

## 5. Modelo de datos (Prisma)

```prisma
enum TourMode { PHOTOS  SPLAT }
enum Arrow    { STRAIGHT  LEFT  RIGHT  UP  DOWN }

model Tour {
  id               String   @id @default(cuid())
  slug             String   @unique
  title            String
  mode             TourMode                  // se elige al crear y no cambia
  coverPath        String?
  floorplanPath    String?                   // imagen del plano
  autopilotSeconds Int      @default(5)      // segundos por estancia
  voiceEnabled     Boolean  @default(true)
  // ---- solo modo SPLAT ----
  splatPath        String?                   // .spz recomendado
  transform        Json?                     // {position, quaternion, scale} si no se niveló en SuperSplat
  planCalibration  Json?                     // 2 pares {px:[x,y], world:[x,z]}
  eyeHeight        Float    @default(1.6)
  walkable         Json?                     // polígono [[x,z], ...]
  spawn            Json?                     // {pos:[x,y,z], yaw}
  rooms            Room[]
  hotspots         InfoHotspot[]
  createdAt        DateTime @default(now())
  updatedAt        DateTime @updatedAt
}

model Room {                                 // estancia: Salón, Cocina...
  id                 String  @id @default(cuid())
  tour               Tour    @relation(fields: [tourId], references: [id], onDelete: Cascade)
  tourId             String
  name               String
  order              Int     @default(0)
  narrationText      String?
  narrationAudioPath String?                 // MP3 generado por TTS
  autopilotNote      String?                 // texto de la tarjeta en el Autopilot
  planX              Float?                  // FOTOS: marcador en el plano (% 0–100)
  planY              Float?
  // ---- modo FOTOS ----
  photoPath          String?                 // WebP procesado con sharp
  photoWidth         Int?                    // tamaño real de la foto procesada
  photoHeight        Int?
  thumbPath          String?                 // miniatura para la tira
  linksFrom          NavLink[] @relation("from")
  linksTo            NavLink[] @relation("to")
  // ---- modo SPLAT ----
  polygon            Json?                   // [[x,z], ...] zona de la estancia
  viewpoint          Json?                   // {pos:[x,y,z], yaw, pitch}: parada del Autopilot
  hotspots           InfoHotspot[]
}

model NavLink {                              // solo FOTOS: flecha de paso
  id         String @id @default(cuid())
  from       Room   @relation("from", fields: [fromRoomId], references: [id], onDelete: Cascade)
  fromRoomId String
  to         Room   @relation("to", fields: [toRoomId], references: [id], onDelete: Cascade)
  toRoomId   String
  x          Float                            // % sobre la foto
  y          Float
  arrow      Arrow  @default(STRAIGHT)
  label      String?
}

model InfoHotspot {                          // punto de información
  id        String  @id @default(cuid())
  tour      Tour    @relation(fields: [tourId], references: [id], onDelete: Cascade)
  tourId    String
  room      Room?   @relation(fields: [roomId], references: [id], onDelete: Cascade)
  roomId    String?                           // FOTOS: obligatorio (foto en la que está)
  title     String
  body      String?
  imagePath String?
  icon      String  @default("info")
  x         Float?                            // FOTOS: % sobre la foto
  y         Float?
  position  Json?                             // SPLAT: [x, y, z]
}
```

### API

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/tours` | Lista de proyectos (Home) |
| POST | `/api/tours` | Crear proyecto `{title, mode}` |
| GET | `/api/tours/<slug>` | Tour completo (estancias, flechas y hotspots anidados) en **una sola petición** para el visor |
| PATCH / DELETE | `/api/tours/<slug>` | Editar / borrar (borra también su carpeta en `storage/`) |
| CRUD | `/api/tours/<slug>/rooms`, `/hotspots`, `/links` | Editor |
| POST | `/api/tours/<slug>/upload` | Subida en streaming a disco (fotos, plano, `.spz`): un archivo por petición, con el tipo y el nombre en la query o en las cabeceras |
| POST | `/api/rooms/<id>/tts` | Genera y cachea el MP3 de narración |
| GET | `/api/files/<ruta>` | Sirve `storage/` con el `Content-Type` correcto y soporte de Range |

> [!IMPORTANT]
> **Subidas**: leer `request.body` como stream y escribirlo directamente a disco. **PROHIBIDO usar `request.formData()`**, porque mete en memoria archivos de hasta 150 MB.

---

## 6. Requisitos del visor

### 6.1 Común a los dos modos

- **Rótulo de estancia** («Cocina») siempre visible y discreto.
- **Minimapa colapsable** en una esquina: imagen del plano, estancia actual resaltada con un pulso suave, y clic/toque para ir a otra estancia o a otro punto.
- **Puntos de info**: icono «i» limpio. Al tocarlo se abre una tarjeta con título, texto e imagen opcional: **panel lateral en PC** y **bottom-sheet en móvil**. Se cierra fácilmente.
- **Narración por voz**: al entrar en una estancia por primera vez se narra su `narrationText` (el MP3 si existe; si no, Web Speech API en `es-ES`). Botón de silencio global. **No se narra nada hasta la primera interacción del usuario** (por las políticas de autoplay de los navegadores). Se usa un **único elemento `Audio`** que se desbloquea en esa primera interacción y se reutiliza para todos los MP3 (si no, Safari en iOS bloquea el sonido cuando avanza el Autopilot).
- **Tour automático (Autopilot)**: botón Play/Pausa. Recorre las estancias en el orden del editor, muestra una tarjeta con el nombre de la estancia y la `autopilotNote` y narra si hay voz (si hay narración, espera a que termine antes de avanzar). **Cualquier clic, toque o tecla lo pausa** sin molestar.
- Controles táctiles grandes (≥ 44 px) que nunca se solapan en pantalla vertical de 390 px.

### 6.2 📷 Modo FOTOS

- **Coordenadas ancladas a la foto**: las `(x%, y%)` de las flechas y de los puntos de info van **siempre sobre la foto**, nunca sobre la pantalla ni sobre el contenedor.
- La foto se pinta dentro de un **contenedor con el `aspect-ratio` exacto de la imagen** (`photoWidth / photoHeight`), y las flechas y los puntos son hijos de ese contenedor, posicionados en %. El visor hace el encuadre (cover), el pan (arrastrando) y el zoom **moviendo ese contenedor entero**, así que las flechas no se mueven entre PC y móvil.
- Toda conversión entre pantalla y foto pasa por `lib/imageCoords.ts`.
- **Flechas fuera de pantalla** (móvil vertical con una foto apaisada): se muestra una pequeña pista en el borde que indica hacia dónde está el paso. Al entrar en una estancia, el encuadre se centra en la flecha principal.
- **Flechas de paso** elegantes en (x%, y%), con el icono según su dirección (recto, izquierda, derecha, subir, bajar).
- **Transición «caminar»**: al pulsar una flecha, la foto actual hace zoom hacia las coordenadas exactas de la flecha (`transform-origin: x% y%` aplicado sobre ese mismo contenedor, escala hasta 1,6) durante unos 550 ms mientras hace crossfade con la foto de destino, que entra con un leve zoom de asentamiento (1,08 → 1).
- **Tira de miniaturas** abajo, discreta y colapsable, para saltar rápido.
- **Autopilot**: Ken Burns muy suave durante `autopilotSeconds` y, después, avanza con la transición «caminar» (hacia la flecha que lleva a la siguiente estancia si existe; si no, zoom frontal).
- Precargar la foto de las estancias conectadas.

### 6.3 🎥 Modo VÍDEO 3D

- **PC**: clic para capturar el ratón (Pointer Lock), WASD/flechas para moverse, ratón para mirar y Shift para ir más rápido. Esc suelta el ratón.
- **Móvil**: joystick abajo a la izquierda para moverse y arrastrar en el resto de la pantalla para mirar.
- **Giroscopio** (DeviceOrientation, pidiendo permiso en iOS): opcional y **solo con HTTPS** (por http con la IP local no funciona en iPhone). Si no hay HTTPS, se oculta la opción.
- La cámara va siempre a la altura `eyeHeight` (no se vuela).
- **Colisión**: los splats no tienen geometría sólida, así que se limita el movimiento al polígono `walkable` (point-in-polygon en el plano XZ). Si el siguiente paso cae fuera, se desliza a lo largo del borde.
- **Teletransporte**: doble clic o doble toque en el suelo para ir allí con una animación suave (lerp de 0,6 s).
- Movimiento independiente de los FPS (usar delta).
- **Minimapa**: punto con un cono que indica la posición y la dirección de la cámara. Conversión mundo↔plano mediante una transformación de semejanza calculada con los 2 puntos de calibración. Si no hay plano, se genera una vista cenital ortográfica del splat (render offscreen una sola vez).
- **Estancia actual** = el polígono de `Room` en el que está la cámara (dispara el rótulo y la narración).
- **Autopilot**: la cámara viaja suavemente de `viewpoint` en `viewpoint` (interpolación de posición + slerp de la orientación), con un giro lento de unos 30° en cada parada.
- **Rendimiento**: `.spz`, barra de progreso de carga, `devicePixelRatio` limitado a 1,5 en móvil y LoD de Spark si va lento. Objetivo: **30 fps o más en un móvil de gama media y 60 en PC**.

---

## 7. Requisitos del editor

### 7.1 Común

- **Home**: lista de proyectos con portada, título y un badge 📷 FOTOS / 🎥 VÍDEO 3D. Acciones: abrir editor, abrir visor y eliminar (con confirmación).
- **Crear proyecto**: título y **elección del modo** con dos tarjetas grandes y claras («Tengo fotos» / «Tengo un vídeo/escaneo 3D»), cada una con una breve explicación de lo que hace falta.
- **Estancias**: crear, renombrar y reordenar (arrastrar), con el texto de narración, el botón **«Generar voz»** (MP3), el botón **«Escuchar»** y la nota del Autopilot.
- **Plano**: subir la imagen del plano.
- **Guardar** (PATCH) con indicador de cambios sin guardar, y **Previsualizar** en el visor.

### 7.2 📷 Modo FOTOS

- Subir varias fotos a la vez: cada foto crea una estancia (se puede renombrar).
- El clic para colocar flechas y puntos se calcula con el `getBoundingClientRect()` de la **imagen** (mediante `screenToImage`), nunca con el de la pantalla.
- Al hacer clic sobre la foto, un selector de modo: **«Flecha de paso»** (elegir estancia de destino, dirección y etiqueta) o **«Punto de info»** (título, texto e imagen opcional).
- Mover (arrastrar) y borrar flechas y puntos fácilmente.
- Pestaña **Plano**: clic en el plano para situar el marcador de cada estancia.

### 7.3 🎥 Modo VÍDEO 3D

- La pantalla es la misma escena 3D con un panel lateral.
- Subir el `.spz` con barra de progreso.
- **Orientación**: sliders de rotación y escala, y botón «Fijar suelo» (por si no se niveló en SuperSplat).
- **Spawn**: colocarse en un punto y pulsar «Empezar aquí».
- **Calibrar el plano**: clic en 2 puntos del plano y en los mismos 2 puntos del suelo en 3D.
- **Zona navegable**: dibujar el polígono sobre el plano.
- **Estancias**: dibujar el polígono de cada estancia sobre el plano y pulsar «Guardar vista para Autopilot» (`viewpoint`).
- **Puntos de info**: clic sobre la escena (raycast contra el splat; si no hay impacto, contra el plano del suelo) y rellenar el formulario. Si el raycast de Spark contra el splat no da buen resultado, se usa directamente el plano del suelo y se anota en las Notas del agente.

---

## 8. Criterios de calidad de código

- TypeScript `strict`, **sin `any`**. Módulos pequeños con una sola responsabilidad.
- Validación con Zod de todo lo que entra por la API. Rutas de archivos saneadas (nada de `../`).
- Consultas de Prisma con `include` para traer el tour completo en una sola consulta.
- Nada de lógica en el bucle de render que pueda precalcularse (por ejemplo, la transformación del plano o los polígonos).
- 3D: reutilizar vectores y cuaterniones en el bucle (cero `new THREE.Vector3()` por frame) y liberar recursos (`dispose()`) al salir del visor o cambiar de tour.
- Componentes de Three.js/Spark solo en el cliente (sin SSR).
- Animaciones con `transform`/`opacity` (GPU), sin tocar el layout.
- Sin dependencias innecesarias. Cada dependencia nueva se anota en las Notas del agente.

---

## 9. Fases y prompts

> Recuerda la sección 0: **una fase cada vez, preguntas antes de empezar y parar al terminar.**

| Fase | Entregable | Cómo validar |
|---|---|---|
| 1 | Base: Next.js, Prisma/SQLite, storage, Home y crear proyecto eligiendo el modo | Creo un proyecto de cada modo, aparecen en la Home con su badge y los puedo borrar |
| 2 | 📷 Editor de fotos y flechas + visor con efecto «caminar» | Subo 4 fotos, las conecto y camino entre ellas en PC y en el móvil |
| 3 | 📷 Puntos de info + plano/minimapa | Pongo un punto de info y un plano, y salto de sala desde el minimapa |
| 4 | Narración por voz (común) + Autopilot de fotos | Al entrar en la cocina habla, y el Play recorre toda la casa solo |
| 5 | 🎥 Visor 3D: subir `.spz` y caminar en PC y en móvil | Camino por mi casa escaneada desde el móvil por la IP local |
| 6 | 🎥 Calibración, zona navegable, estancias y minimapa 3D | No atravieso paredes y el punto del mapa coincide |
| 7 | 🎥 Puntos de info 3D + narración por zonas + Autopilot 3D | Creo un punto en el editor y aparece en el visor; el Play recorre la casa |
| 8 | Pulido final: cargas, errores, móvil y UI | Prueba completa en un móvil de gama media |

**Requisito previo de la Fase 5 (lo hace Christian):** capturar la casa con Scaniverse, limpiarla en SuperSplat y exportar el `.spz` (comprobar que se ve bien en superspl.at).

---

### Fase 1 · Base del proyecto y elección de modo

```
Lee tour_virtual.md entero (sobre todo las secciones 0, 3, 4 y 5). Vamos a hacer SOLO la Fase 1.
Antes de escribir código, hazme las preguntas que necesites y espera mi respuesta.

Crea la base de la app con Next.js (App Router), TypeScript strict, Tailwind CSS, Lucide, Prisma + SQLite y Zod:
1. Esquema Prisma completo de la sección 5 y migración inicial.
2. lib/db.ts, lib/storage.ts (guardar en storage/tours/<slug>/..., borrar carpeta, rutas seguras), lib/schemas.ts y lib/types.ts.
3. API: GET/POST /api/tours, GET/PATCH/DELETE /api/tours/[slug], /api/files/[...path] con Content-Type y Range.
4. Home: lista de proyectos con portada (placeholder si no hay), título, badge 📷 FOTOS / 🎥 VÍDEO 3D y acciones abrir editor / abrir visor / eliminar (con confirmación).
5. Crear proyecto: título + elección del modo con dos tarjetas grandes («Tengo fotos» / «Tengo un vídeo o escaneo 3D») y explicación breve. El slug se genera a partir del título.
6. Las páginas /editor/[slug] y /tour/[slug] existen pero solo muestran el título, el modo y «En construcción».
7. Script dev con -H 0.0.0.0 que muestre en consola la URL con la IP local para el móvil, y configurar allowedDevOrigins con la IP local en next.config.
8. Inicializar git con un .gitignore que excluya storage/, prisma/dev.db, .env.local y node_modules.
Diseño blanco, limpio, luminoso y mobile-first.

Al terminar: arranca el servidor, verifica que no hay errores, actualiza la sección 10 y PARA.
```

### Fase 2 · 📷 Editor de fotos, flechas de paso y efecto «caminar»

```
Lee tour_virtual.md (secciones 0, 6.1, 6.2, 7.1 y 7.2). Vamos a hacer SOLO la Fase 2.
Antes de escribir código, hazme las preguntas que necesites y espera mi respuesta.

Editor (modo FOTOS):
- Subir varias fotos a la vez (cada una crea una estancia), renombrarlas y reordenarlas arrastrando. Borrar estancia.
- Subida en streaming (nunca formData). Al subir cada foto, procesarla con sharp: corregir la orientación EXIF, reducir a ~2560 px de lado mayor, convertir a WebP, generar una miniatura y guardar photoWidth/photoHeight.
- El clic en la foto se convierte a (x%, y%) con screenToImage de lib/imageCoords.ts, usando el rect de la imagen.
- Seleccionar una estancia y hacer clic en la foto para colocar una Flecha de paso en (x%, y%): estancia de destino, dirección (recto, izquierda, derecha, subir, bajar) y etiqueta opcional.
- Mover (arrastrar) y borrar flechas. Botón Guardar con indicador de cambios sin guardar. Botón Previsualizar.

Visor (modo FOTOS):
- Coordenadas ancladas a la foto con lib/imageCoords.ts (ver 6.2): contenedor con el aspect-ratio de la foto, flechas hijas en %, y encuadre cover, pan y zoom moviendo el contenedor entero.
- Pistas en el borde para las flechas fuera de pantalla y encuadre inicial centrado en la flecha principal.
- Flechas elegantes y claras según su dirección.
- Transición «caminar»: zoom hacia el (x%, y%) de la flecha (transform-origin, escala hasta 1.6, ~550 ms) con crossfade hacia la foto destino, que entra con un zoom de asentamiento de 1.08 a 1.
- Tira de miniaturas abajo, discreta y colapsable. Precarga de las fotos conectadas.
- Rótulo con el nombre de la estancia actual.

Validación extra: coloco una flecha en una puerta desde el PC y en el móvil vertical aparece exactamente en la misma puerta.

Al terminar: arranca el servidor, verifica que no hay errores, explica cómo probarlo en el móvil, actualiza la sección 10 y PARA.
```

### Fase 3 · 📷 Puntos de información y plano interactivo

```
Lee tour_virtual.md (secciones 0, 6.1, 6.2 y 7). Vamos a hacer SOLO la Fase 3.
Antes de escribir código, hazme las preguntas que necesites y espera mi respuesta.

1. Puntos de info:
   - En el editor, al hacer clic en la foto, selector «Flecha de paso» / «Punto de info».
   - El punto guarda (x%, y%), título, descripción e imagen opcional. Se puede mover y borrar.
   - En el visor: icono «i» discreto que abre una InfoCard (panel lateral en PC, bottom-sheet en móvil), fácil de cerrar.
2. Plano / minimapa (componente compartido Minimap, preparado para usarse también en 3D):
   - En el editor, pestaña «Plano»: subir la imagen y hacer clic para situar el marcador de cada estancia.
   - En el visor: minimapa colapsable en una esquina, estancia actual resaltada con un pulso suave y clic en otra para ir allí con la transición «caminar».

Al terminar: arranca el servidor, verifica que no hay errores, revisa el diseño a 390 px, actualiza la sección 10 y PARA.
```

### Fase 4 · Narración por voz IA y tour automático (Autopilot) en FOTOS

```
Lee tour_virtual.md (secciones 0, 3, 6.1 y 6.2). Vamos a hacer SOLO la Fase 4.
Antes de escribir código, hazme las preguntas que necesites (por ejemplo, qué proveedor de TTS y qué voz) y espera mi respuesta.

1. Narración (features/narrator.ts, independiente del modo):
   - En el editor, por estancia: texto de narración, botón «Escuchar» (Web Speech es-ES) y botón «Generar voz», que llama a POST /api/rooms/[id]/tts, genera el MP3 con el proveedor configurado en .env.local y lo guarda en storage/. Si no hay API key, el botón se desactiva con un aviso claro.
   - En el visor: al entrar por primera vez en una estancia se narra (el MP3 si existe y, si no, Web Speech). Botón de silencio global. No se narra nada hasta la primera interacción.
   - Un único elemento Audio, desbloqueado en la primera interacción y reutilizado para todos los MP3.
2. Autopilot (features/autopilot.ts como máquina de estados reutilizable para 3D):
   - Botón Play/Pausa en el visor. Recorre las estancias en orden: Ken Burns suave durante autopilotSeconds (configurable en el editor), tarjeta con el nombre y la autopilotNote, espera a que termine la narración y avanza con la transición «caminar» (hacia la flecha que lleva a la siguiente estancia o, si no hay, zoom frontal).
   - Cualquier clic, toque o tecla lo pausa.

Al terminar: arranca el servidor, verifica que no hay errores, actualiza la sección 10 y PARA.
```

### Fase 5 · 🎥 Visor 3D: subir el splat y caminar

```
Lee tour_virtual.md (secciones 0, 2, 3, 6.3 y 7.3). Vamos a hacer SOLO la Fase 5.
Antes de escribir código, hazme las preguntas que necesites y espera mi respuesta.
Comprueba la versión actual de Three.js y @sparkjsdev/spark y su API antes de usarlas, y anótalo en las Notas del agente.

- Editor (modo VÍDEO 3D): subir el .spz/.ply en streaming con barra de progreso. Sliders de rotación y escala, y botón «Fijar suelo» (guardar en transform). Botón «Empezar aquí» (spawn). Ajuste de eyeHeight.
- Visor 3D (solo cliente, sin SSR): SparkRenderer + carga del splat con barra de progreso.
- Controles PC: Pointer Lock, WASD/flechas, ratón y Shift para correr. Controles móvil: joystick nipplejs a la izquierda y arrastre para mirar. Giroscopio opcional (con permiso en iOS) solo si hay HTTPS (--experimental-https); si no, se oculta.
- Cámara a eyeHeight, movimiento basado en delta y teletransporte con doble clic o doble toque al suelo (lerp de 0,6 s).
- Rendimiento: devicePixelRatio ≤ 1,5 en móvil, cero allocations por frame y dispose() al salir.
Todavía sin colisiones ni minimapa.

Al terminar: arranca el servidor, verifica que no hay errores, mide los FPS en PC, actualiza la sección 10 y PARA.
```

### Fase 6 · 🎥 Calibración, zona navegable, estancias y minimapa 3D

```
Lee tour_virtual.md (secciones 0, 6.3 y 7.3). Vamos a hacer SOLO la Fase 6.
Antes de escribir código, hazme las preguntas que necesites y espera mi respuesta.

- Editor: calibrar el plano (2 puntos en el plano + los mismos 2 en el suelo 3D → transformación de semejanza), dibujar el polígono navegable y dibujar el polígono de cada estancia sobre el plano. Si no hay plano, generar una vista cenital ortográfica del splat (render offscreen una sola vez) y usarla como plano.
- Visor: colisión point-in-polygon con el polígono navegable, deslizando a lo largo del borde. Detección de la estancia actual (rótulo). Minimapa compartido con un punto y un cono de dirección, y tocar el mapa para teletransportarse (si está dentro de la zona navegable).
- Todo lo que se pueda precalcular (matrices, polígonos) se precalcula fuera del bucle.

Al terminar: arranca el servidor, verifica que no hay errores, actualiza la sección 10 y PARA.
```

### Fase 7 · 🎥 Puntos de info 3D, narración por zonas y Autopilot 3D

```
Lee tour_virtual.md (secciones 0, 6.1, 6.3 y 7.3). Vamos a hacer SOLO la Fase 7.
Antes de escribir código, hazme las preguntas que necesites y espera mi respuesta.

- Puntos de info 3D: en el editor, clic en la escena → raycast contra el splat (si no hay impacto, contra el suelo) → formulario. Si el raycast contra el splat falla, usar el suelo y anotarlo en las Notas del agente. En el visor, marcadores que miran a la cámara y escalan con la distancia, y que abren la misma InfoCard que en FOTOS.
- Narración: reutilizar features/narrator.ts al entrar en el polígono de cada estancia.
- Autopilot 3D: en el editor, botón «Guardar vista para Autopilot» por estancia (viewpoint). En el visor, reutilizar features/autopilot.ts: viaje suave entre viewpoints (lerp + slerp), giro lento en cada parada, tarjeta, narración y pausa con cualquier interacción.

Al terminar: arranca el servidor, verifica que no hay errores, actualiza la sección 10 y PARA.
```

### Fase 8 · Pulido final

```
Lee tour_virtual.md entero. Vamos a hacer SOLO la Fase 8.
Antes de empezar, propónme una lista de mejoras priorizadas y espera a que elija.

Revisión de: estados de carga y de error (archivo corrupto, tour vacío, sin plano), pantallas vacías con instrucciones claras, accesibilidad básica, diseño a 390 px (botones, tarjetas, minimapa y joystick nunca se solapan), rendimiento en un móvil de gama media (30 fps o más en 3D) y limpieza de código y dependencias.

Al terminar: actualiza la sección 10 y PARA.
```

---

## 10. Progreso (lo actualiza el agente)

Leyenda: ⬜ pendiente · 🔄 en curso · ✅ hecho · 🟢 validado por Christian

| Fase | Estado | Validada |
|---|---|---|
| 1 · Base + elección de modo | ✅ | 🟢 |
| 2 · 📷 Editor de fotos + «caminar» | ✅ | 🟢 |
| 3 · 📷 Puntos de info + plano/minimapa | ✅ | 🟢 |
| 4 · Voz IA + Autopilot de fotos | ✅ | 🟢 |
| 5 · 🎥 Visor 3D caminando | ⬜ _(aparcado)_ | — |
| 6 · 🎥 Calibración + límites + minimapa 3D | ⬜ _(aparcado)_ | — |
| 7 · 🎥 Info 3D + voz por zonas + Autopilot 3D | ⬜ _(aparcado)_ | — |
| 8 · Pulido final | ✅ | 🟢 |
| 9 · 🧊 Tour 3D desde vídeo/fotos (COLMAP + Brush en el Mac) | ✅ | — |

### Tareas de la fase actual

_(el agente desglosa aquí las tareas de la fase en curso y las va marcando con ✅)_

### Preguntas pendientes para Christian

_(el agente apunta aquí las preguntas antes de empezar cada fase, y las respuestas)_

**Fase 1** (respondidas: «OK a todo lo recomendado»)
- Ubicación → raíz de `tours virtuales/`.
- Next.js última estable; si no trae `next lint`, se usa `eslint .`.
- Prisma → 6.x (≥ 6.2), sin driver adapter.
- Eliminar → modal de confirmación propio.
- Slug → minúsculas, sin tildes/ñ, guiones, sufijo `-2`, `-3`… si existe; `tour` si queda vacío.
- PATCH → solo campos editables (`title`, `autopilotSeconds`, `voiceEnabled`…); `mode` y `slug` inmutables.
- Puerto 3000 y npm.

**Fase 2** (respondidas: «sí a todo, las fotos con IA también»)
- Portada automática → la primera foto pasa a ser `coverPath` (si se borra, pasa a la siguiente).
- Nombre inicial → nombre de archivo limpio, o «Estancia N» si es un código tipo `IMG_1234`.
- Guardado → subidas de fotos al momento; renombrar, reordenar y flechas con estado «Cambios sin guardar» + botón Guardar.
- Fotos de prueba → 4 fotos coherentes de un piso generadas con IA en `sample-photos/` (ignorada en git).

**Fase 3** (respondidas: «sí a todo»)
- Minimapa → arriba a la derecha, expandido en PC y plegado por defecto en móvil (sin solapes con la tira inferior).
- Icono de puntos de info → «i» limpio y uniforme.
- Demo → generar plano en planta con IA y cargarlo en `Piso Demo IA` junto a 2 puntos de info de ejemplo.

**Fase 4** (respondidas: «dale a todo recomendado + API key de OpenAI en `.env.local`»)
- Proveedor TTS → soporte automático para OpenAI (`gpt-4o-mini-tts`, voz `coral`) y ElevenLabs (`eleven_multilingual_v2`), con fallback Web Speech `es-ES` gratis.
- API key de OpenAI guardada en `.env.local` (ignorada por git).
- Demo → añadir narraciones y notas de Autopilot en español a las 8 estancias del **Dúplex Demo IA con Jardín**.

**Fase 5** (respondidas: «sí a todo, crea también archivo»)
- Archivo de prueba → generar un `.ply` 3D de prueba sintético (habitación con paredes, suelo, muebles y puerta) en `sample-photos/` y cargarlo en un tour demo 3D para probar al instante.
- PC sin Pointer Lock → permitir también arrastrar el ratón para mirar además del clic para Pointer Lock + WASD.
- FPS → pastilla discreta en esquina del visor 3D.

**Fase 6** (respondidas: «ok»)
- Vista cenital automática → botón «Generar plano desde 3D» en el editor (guarda `floorplanPath` + `planCalibration` exacta) y fallback cenital en memoria en el visor si no hay plano.
- Demo 3D → pre-configurar en **Salón Demo 3D** la calibración, el polígono navegable y 2 zonas de estancia.

**Fase 8** (respondidas: «hazlo» → todas las mejoras P1–P4)
- P1 (error global + foto rota), P2 (pinch-to-zoom + 390 px sin solapes + autocierre minimapa móvil), P3 (editar título, `⌘S`/`Ctrl+S`, Toast, drag & drop de archivos), P4 (teclado en visor + `npm run build`).

### Historial

_(resumen de las tareas de cada fase cerrada, con la fecha y el commit)_

- **2026-12-13 · Fase 1 · Base del proyecto y elección de modo**: Scaffold Next.js 16.5 + TS strict + Tailwind + Lucide + Prisma 6/SQLite + Zod; esquema completo y migración `init`; `lib/` (`db`, `storage`, `schemas`, `types`, `imageCoords`, `slug`, `tours`, `serialize`, `mime`, `range`, `fileUrl`, `http`); API `/api/tours`, `/api/tours/[slug]` y `/api/files/[...path]` con Range; Home, `/tours/new` con 2 tarjetas de modo y stubs `/editor/[slug]` y `/tour/[slug]`; `scripts/dev.mjs` con `-H 0.0.0.0` + IP local + `allowedDevOrigins`. Commit: `Fase 1 · Base del proyecto y elección de modo`.
- **2026-12-13 · Fase 2 · 📷 Editor de fotos + caminar**: `sharp@0.35.6` (`lib/imageProcess.ts`) con EXIF, máx. 2560 px, WebP y miniatura; subida en streaming (`/api/tours/[slug]/upload`, sin `formData()`); CRUD de estancias y flechas (`/rooms`, `/links`) con portada automática; `PhotoEditor` (subida múltiple, renombrar, reordenar arrastrando, colocar/arrastrar/borrar flechas con `screenToImage`, botón Guardar y Previsualizar); `PhotoViewer` (contenedor con `aspect-ratio` exacto, cover + pan + zoom, centrado en flecha principal, pistas en borde, transición «caminar» 550 ms, precarga y `RoomStrip`). Commit: `Fase 2 · Editor de fotos + caminar`.
- **2026-12-13 · Fase 3 · 📷 Puntos de info + plano/minimapa**: subida en streaming de plano (`type=plan`) e imagen de punto de info (`type=hotspot`); CRUD y sincronización de `InfoHotspot` (`lib/hotspots.ts`, `/hotspots`) con limpieza de imágenes huérfanas; `planX`/`planY` en estancias; pestaña `Plano` (`FloorplanEditor`) y herramienta «Punto de info» (`HotspotMarker`, `HotspotFormPanel`) en `PhotoEditor`; visor compartido `InfoCard` (panel lateral en PC / bottom-sheet en móvil) y `Minimap` colapsable preparado para 3D. Commit: `Fase 3 · Puntos de info + plano y minimapa`.
- **2026-12-13 · Fase 4 · Voz IA + Autopilot de fotos**: TTS en servidor (`lib/tts.ts`, `POST /api/rooms/[id]/tts`, `GET /api/tts/status`) compatible con OpenAI y ElevenLabs sin dependencias extra; `features/narrator.ts` (único `Audio` desbloqueado en primer toque para Safari iOS + Web Speech `es-ES`); `features/autopilot.ts` reutilizable para 3D; `RoomNarrationPanel` en editor; `AutopilotBar`, silencio global y Ken Burns en `PhotoViewer`. Commit: `Fase 4 · Voz IA + Autopilot de fotos`.
- **2026-12-13 · Fase 5 · 🎥 Visor 3D caminando**: `three@0.187.0` + `@sparkjsdev/spark@2.4.0` + `nipplejs@1.0.4`; subida en streaming de `.spz`/`.ply` (`type=splat`); `splat/scene.ts` (`SparkRenderer`, `SplatMesh` con LoD, `devicePixelRatio ≤ 1.5` en móvil, FPS y `dispose()`); `splat/controls.ts` (Pointer Lock + WASD + Shift + arrastre en PC, `nipplejs` + arrastre en móvil, giroscopio solo HTTPS, teletransporte lerp 0,6 s, cero allocations por frame); `SplatEditor` y `SplatViewer` sin SSR (`SplatDynamic`). Commit: `Fase 5 · Visor 3D caminando`.
- **2026-12-13 · Limpieza 3D**: retirado el modo Vídeo 3D y sus dependencias por decisión de Christian para centrar la app 100% en el modo Fotos. Commit: `Limpieza: retirar modo Vídeo 3D y centrar app en Fotos`.
- **2026-12-14 · Fase 8 · Pulido final**: `app/error.tsx` y aviso de foto rota en `PhotoViewer`; pinch-to-zoom, doble toque, tarjeta Autopilot sin solapes a 390 px y autocierre del minimapa móvil; `Toast.tsx`, edición de título inline, `⌘S`/`Ctrl+S` y drag & drop de fotos en `PhotoEditor`; atajos de teclado (`←`/`→`, `Espacio`, `M`) en visor; `tsc --noEmit`, `eslint .` y `npm run build` verificados. Commit: `Fase 8 · Pulido final`.

### Notas del agente

**Fase 9 (2026-12-14) · Tour 3D desde vídeo o fotos**
- Flujo: subir vídeo(s)/fotos al editor (`type=capture`, en `storage/tours/<slug>/capture/`) → «Generar 3D» → cola en segundo plano (`lib/recon/jobs.ts`, una a la vez) → `lib/recon/pipeline.ts`:
  1. Fotogramas con `ffmpeg` (3 candidatos por fotograma y se queda el más nítido, varianza del laplaciano con sharp); fotos con sharp (HEIC vía `sips`).
  2. `colmap automatic_reconstructor` (sparse, `--use_gpu 0`, `OPENCV`, `video`/`individual`). Se elige el modelo con más cámaras.
  3. Nivelación automática (`lib/recon/align.ts`): arriba = media del «arriba» de las cámaras, suelo = percentil 5 % de los puntos, escala para que el móvil quede a 1,5 m, inicio = primera cámara, zona caminable = caja de los puntos. Se guarda en `transform`, `spawn`, `eyeHeight`, `walkable`.
  4. `brush` (CLI, GPU del Mac vía WebGPU/Metal) con progreso deducido de los checkpoints exportados.
  5. PLY → SPZ con `transcodeSpz` de Spark en un proceso Node aparte (`scripts/recon/ply-to-spz.mjs`).
- Presets: rápida (140 fotogramas, 1280 px, 8k iteraciones, SH1) y alta (240, 1920 px, 30k, SH2).
- Estado en BD: `reconStatus/Stage/Progress/Message/Quality/StartedAt/FinishedAt` (migración `reconstruccion_3d`). Registro en `storage/tours/<slug>/recon.log`.
- Instalación en el Mac: `npm run setup:3d` (Homebrew: `ffmpeg`, `colmap`; Brush en `tools/bin/brush`). Rutas sobrescribibles con `FFMPEG_BIN`, `FFPROBE_BIN`, `COLMAP_BIN`, `BRUSH_BIN`.
- Probado en Linux con COLMAP 3.9.1 real + vídeo sintético y un Brush simulado (sin GPU). **Falta probar Brush real en el Mac.**
- Visor 3D recuperado de la Fase 5 (`components/splat/`), con límites de la casa y paso a 1,4 m/s.

_(decisiones tomadas, problemas encontrados, comandos útiles, versiones de librerías…)_

**Fase 1 (2026-12-13)**
- **Versiones instaladas**:
  - `next`: `16.5.1` (con `cacheComponents: true` y `partialPrefetching: true`; `eslint-config-next`: `16.5.1`).
  - `react` / `react-dom`: `19.3.1`.
  - `typescript`: `^5` (`strict: true`).
  - `tailwindcss`: `4.3.3` + `@tailwindcss/turbopack`: `4.3.3`.
  - `lucide-react`: `^1.91.0`.
  - `zod`: `^4.6.7`.
  - `prisma` / `@prisma/client`: `^6.19.3` (SQLite con soporte nativo de `Json`, sin driver adapter).
  - `eslint`: `^10` (Next 16 ya no incluye `next lint`; el script `lint` usa `eslint .`).
- **Decisiones**:
  - Proyecto creado en la raíz de `tours virtuales/` (junto a `tour_virtual.md`).
  - `DATABASE_URL="file:./dev.db"` en `.env` (no secreto) y `.env.local` ignorado en `.gitignore` para futuras API keys.
  - `Next.js 16.5` trae `cacheComponents: true`: las lecturas dinámicas de BD en páginas (`TourList`, `UnderConstruction`) van envueltas en `<Suspense>` y usan `connection()` en listados dinámicos (`GET /api/tours`, `TourList`) para leer siempre datos frescos.
  - `scripts/localIp.mjs` detecta las IPv4 locales privadas y se comparte entre `scripts/dev.mjs` (imprime URL de PC y móvil) y `next.config.ts` (`allowedDevOrigins`).
  - `lib/storage.ts` valida cada segmento con `^[a-zA-Z0-9._-]+$` y verifica que la ruta resuelta quede dentro de `storage/` (impidiendo `../`). Incluye `saveTourStream` con `pipeline` para futuras subidas en streaming sin `formData()`.
  - `PATCH /api/tours/[slug]` usa esquema Zod `.strict()` que rechaza `mode` y `slug` (inmutables).
  - `ConfirmDialog` usa `<dialog>` nativo con botones táctiles ≥ 44 px (`min-h-11`).
- **Incidencia resuelta**: La caché global de npm (`/Users/c.reeyes/.npm/_cacache`) tenía archivos propiedad de root (`EACCES`); se instaló usando `--cache /tmp/tv-npm-cache` sin modificar la caché del sistema.
- **Comandos útiles**:
  - `npm run dev` → arranca Next en `0.0.0.0:3000` e imprime la URL local y la de red (`http://<IP>:3000`).
  - `npm run typecheck` → `tsc --noEmit`.
  - `npm run lint` → `eslint .`.
  - `npm run db:migrate` → `prisma migrate dev`.
  - `npm run db:studio` → visor visual de SQLite.

**Fase 2 (2026-12-13)**
- **Dependencia nueva**: `sharp@0.35.6` (orientación EXIF `.rotate()`, redimensión máx. 2560 px sin agrandar, WebP calidad 84, miniatura 480×320 WebP calidad 76).
- **Decisiones**:
  - Subida en streaming (`POST /api/tours/[slug]/upload?type=photo&filename=...`) leyendo `request.body` a un archivo temporal en `storage/tours/<slug>/photos/` y procesándolo con `sharp` sin usar `formData()`.
  - Al crear la primera estancia con foto, se asigna automáticamente `coverPath` en el tour; al borrar esa estancia se eliminan foto+miniatura de disco y se reasigna `coverPath` a la siguiente estancia disponible.
  - En `PhotoEditor`, la imagen se renderiza con sus dimensiones intrínsecas (`w-auto h-auto max-h-[68vh] max-w-full`) dentro de un `div` `inline-block` para evitar cualquier *letterboxing* y garantizar que `imgRef.getBoundingClientRect()` coincida exactamente con los porcentajes `(x%, y%)` de las flechas.
  - En `PhotoViewer`, el contenedor de la foto tiene el tamaño exacto `cover` calculado desde `photoWidth / photoHeight` y el viewport medido con `ResizeObserver`. Pan, zoom, encuadre inicial en la flecha principal y la transición «caminar» (`transform-origin` en `(x%, y%)`, escala `1 → 1.6` + crossfade + asentamiento `1.08 → 1` en 550 ms) mueven ese contenedor entero usando solo `transform`/`opacity`. Las pistas en el borde usan `imageToScreen` de `lib/imageCoords.ts`.
  - Se generaron 4 fotos coherentes de prueba con IA en `sample-photos/` (añadida a `.gitignore`) y se dejó pre-cargado el proyecto de demo `Piso Demo IA` (`/tour/piso-demo-ia`) para probar al instante.

**Fase 3 (2026-12-13)**
- **Sin dependencias nuevas**.
- **Decisiones**:
  - `POST /api/tours/[slug]/upload` ampliado en streaming para `type=plan` (máx. 2048 px WebP, reemplaza `floorplanPath` y limpia el anterior) y `type=hotspot` (máx. 1600 px WebP).
  - `syncTourHotspots` (`PUT /api/tours/[slug]/hotspots`) reemplaza los puntos en una transacción y borra de disco las imágenes huérfanas que hayan dejado de usarse.
  - `InfoCard.tsx` es responsivo y compartido (panel lateral derecho en PC, *bottom-sheet* en móvil, cierre por botón, fondo o Esc).
  - `Minimap.tsx` es compartido y preparado para Fase 6 (admite `cameraPose` y `onPlanClick` opcionales); va arriba a la derecha, desplegado en PC y plegado por defecto en móvil (`< 640px`) para no solaparse con `RoomStrip` a 390 px.
  - Generado `sample-photos/plano-piso.jpg` con IA y cargado en `Piso Demo IA` con las 4 estancias situadas y 2 puntos de información de ejemplo.

**Fase 4 (2026-12-13)**
- **Sin dependencias nuevas** (`fetch` nativo contra OpenAI / ElevenLabs).
- **Decisiones**:
  - `src/lib/tts.ts` detecta `OPENAI_API_KEY` (`gpt-4o-mini-tts`, voz `coral`, instrucciones de guía inmobiliario en español) o `ELEVENLABS_API_KEY` (`eleven_multilingual_v2`) en `.env.local`.
  - `POST /api/rooms/[id]/tts` guarda el MP3 en `storage/tours/<slug>/tts/<roomId>-<hash>.mp3`, borra el MP3 anterior si existía y devuelve `narrationAudioPath`.
  - `src/features/narrator.ts` reutiliza un único `HTMLAudioElement` desbloqueado en la primera interacción (WAV silencioso de 44 bytes para Safari iOS), usa MP3 si existe y Web Speech `es-ES` como fallback.
  - `src/features/autopilot.ts` es independiente del modo (reutilizable en Fase 7 para 3D): espera en paralelo `autopilotSeconds` y el fin de la narración, y se pausa ante cualquier `pointerdown`/`keydown` fuera de los controles de Autopilot.
  - Pre-generados los 8 MP3 con OpenAI TTS y notas de Autopilot en el **Dúplex Demo IA con Jardín** (`/tour/piso-demo-ia`).

**Fase 5 (2026-12-13)**
- **Dependencias nuevas y API verificada**:
  - `three@0.187.0` + `@types/three@0.187.0`.
  - `@sparkjsdev/spark@2.4.0` (peer `three >= 0.180.0`): `SparkRenderer({ renderer })` añadido a la escena (con `WebGLRenderer({ antialias: false })` recomendado por Spark), `SplatMesh({ url, lod: true, onProgress, onLoad })`, `mesh.initialized`, `mesh.getBoundingBox(true)` (usado para «Fijar suelo») y `.dispose()` en ambos.
  - `nipplejs@1.0.4` (con tipos integrados): en v1.0.4 el callback de `.on("move", (evt) => ...)` recibe un único objeto `evt` con `evt.data.vector`.
- **Decisiones**:
  - Subida de `.spz`/`.ply`/`.splat`/`.ksplat`/`.sog` en streaming (`POST /api/tours/[slug]/upload?type=splat`), enviando el `File` directo con `XMLHttpRequest` para barra de progreso real sin `FormData`.
  - Carga estrictamente cliente mediante `src/components/splat/SplatDynamic.tsx` (`next/dynamic(..., { ssr: false })`).
  - `WalkControls` prealoca todos los `Vector3`, `Raycaster` y `Plane` (cero allocations por frame), bloquea la cámara a `eyeHeight`, soporta Pointer Lock + arrastre en PC, `nipplejs` + arrastre en móvil, teletransporte doble clic/toque (lerp 0,6 s) y oculta el botón de giroscopio si no hay HTTPS (`window.isSecureContext`).
  - Generado `sample-photos/habitacion-demo-3d.ply` (7 563 splats, 414 KB) y cargado en **Salón Demo 3D** (`/tour/salon-demo-3d`) para probar el recorrido 3D al instante.

**Fase 6 (2026-12-13)**
- **Sin dependencias nuevas**.
- **Decisiones**:
  - `calibrate.ts` precalcula la transformación de semejanza 2D (`buildPlanTransform`) fuera del bucle y ofrece `worldToPlanInto` sin allocations + `worldYawToPlanAngle` para orientar el cono en el minimapa.
  - `bounds.ts` resuelve la colisión `pointInPolygon` en XZ con deslizamiento por el borde más cercano (`resolveWalkableMove`, cero allocations) y detecta la estancia actual (`findRoomAtXZ`).
  - `SplatScene.captureTopDownPlan()` renderiza una vista cenital ortográfica offscreen (640×640, una sola vez) y devuelve imagen + calibración exacta; usada en el botón «Vista cenital» del editor y como fallback en memoria en el visor si no hay plano subido.
  - `Minimap.tsx` ahora dibuja punto + cono de dirección SVG y admite `floorplanDataUrl` y `onPlanClick` para teletransporte (validado contra `walkable`).
  - Pre-configurado **Salón Demo 3D** con `walkable` (±2,6 m) y 2 zonas (`Zona puerta` y `Zona sofá y ventanal`).

**Limpieza 3D (2026-12-13)**
- Christian decidió retirar el modo Vídeo/3D por ahora y centrarse 100% en el modo **📷 FOTOS**.
- Eliminada toda la carpeta `src/components/splat/`, `ModeCard.tsx`, `ModeBadge.tsx`, `UnderConstruction.tsx`, el tour demo 3D y `sample-photos/habitacion-demo-3d.ply`.
- Desinstaladas las dependencias 3D (`three`, `@types/three`, `@sparkjsdev/spark`, `nipplejs`).
- Simplificados `/tours/new`, Home, `/editor/[slug]`, `/tour/[slug]`, `Minimap.tsx` y `POST /api/tours/[slug]/upload` para trabajar directamente con fotos. El esquema Prisma se mantiene sin romper migraciones ni datos existentes (**Dúplex Demo IA con Jardín** intacto).

**Fase 8 · Pulido final (2026-12-14)**
- **Sin dependencias nuevas** (`package.json` con 7 dependencias de runtime).
- **Mejoras aplicadas (P1–P4)**:
  - `src/app/error.tsx` (error global con «Reintentar» y «Ir a proyectos») y estado de foto rota/faltante en `PhotoViewer`.
  - Pinch-to-zoom con dos dedos y doble toque (1,7× / reset) en `PhotoViewer`, tarjeta del Autopilot ajustada en móvil (`top-28`) para no solaparse con el botón «Plano» a 390 px, y autocierre del minimapa móvil al seleccionar estancia.
  - `src/components/ui/Toast.tsx` + edición del título del proyecto en cabecera del editor, atajo `⌘S`/`Ctrl+S` para guardar y *drag & drop* de archivos de fotos desde Finder.
  - Atajos de teclado en el visor: `←`/`→` (estancia anterior/siguiente), `Espacio` (Play/Pausa Autopilot) y `M` (silenciar/activar voz).
- **Verificación**: `tsc --noEmit`, `eslint .` y `npm run build` (9/9 rutas compiladas en producción) pasados con 0 errores.

---

## 11. Ideas futuras (NO entran en la V1)

- **Comparador Antes/Después**: foto «Después (reforma)» por estancia con cortinilla deslizable (ratón y táctil) y etiquetas «Actual» / «Propuesta».
- **QR para abrirlo en el móvil**: botón «Abrir en móvil» que detecta la IP local y muestra un QR.
- **Enlace público / embed** en la web de la inmobiliaria (requeriría despliegue y almacenamiento S3/R2).
- **Exportar el tour** como web estática autocontenida.
- **Varias plantas** por tour (selector de planta en el minimapa).
- **Tours mixtos**: fotos y 3D en el mismo proyecto.
- **Migrar a Postgres** si algún día se despliega.
