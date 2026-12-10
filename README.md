# WaterWiki

**AWS Amplify:** esta rama integra la versión publicada de WaterWiki con DynamoDB, S3 y Secrets Manager. Consulta [AWS_SETUP.md](AWS_SETUP.md).

Registro comunitario de apariencia del agua. React + Google Maps, SQLite en Cloudflare D1 y fotografías en R2. Guadalajara es la ciudad inicial si no se permite ubicación; CDMX y Monterrey también tienen cobertura piloto.

## Uso local

Node 22.13+ y pnpm: `pnpm install`, `pnpm dev`. Abre http://localhost:5173.

Si `.env.local` contiene `CLOUD_API_ORIGIN=https://clara-agua-comunidad.nicelemur6.chatgpt.site`, la interfaz local utiliza el backend compartido en nube mediante proxy REST, fotos y WebSocket. Sin esa variable, usa una base SQLite aislada en `runtime/clara.sqlite`; los antiguos registros JSON se importan sin borrarse. Los entornos de pruebas usan bases temporales independientes.

## Implementado

- Google Maps, selector de ciudad, búsqueda y filtros. Tocar un punto abre directamente las fotos, fechas y observaciones. Guadalajara metropolitana incluye 2,335 polígonos y un filtro de sus nueve municipios (IIEG / INE 2024). CDMX y Monterrey conservan centros de referencia.
- Histórico manipulable: deslizador por muestra, miniaturas, anterior/siguiente y detalle visible. Línea de tiempo del mapa por fecha, hitos y regreso a hoy.
- Permiso de ubicación al entrar: se identifica el estado usando límites INEGI/geoBoundaries en el navegador. No se guardan ni envían coordenadas al servidor. La cobertura piloto y sus límites se explican si no hay datos para ese estado. Nunca se sobrescribe una ciudad seleccionada manualmente con una detección tardía. Se invita a aportar en la ciudad mostrada.
- Tres tarjetas de instrucciones con iconos Lucide. Apariencia fija en modo claro y materiales/gradientes exactos de Sobre. Morphicons para cambios de estado; respeta movimiento reducido.
- Panorama con conteo de 650 ms, easing cuártico y replay al tocar, adaptado del hook de Sobre; barras de 48 pares de puntos con puntero animado. Sin introducir reglas de nómina en datos de agua.
- Guadalajara: 6,312 muestras ficticias en 1,401 de las 2,335 colonias y asentamientos (60%), distribuidas entre los nueve municipios. Se conservan los 420 escenarios centrales y la cobertura anterior. Se reutilizan las imágenes suministradas; no describen condiciones reales ni resultados de IA.
- Clasificación automática al subir una imagen. Reducción a 2048 px, JPEG .92 sin filtros ni recorte; una sola llamada de visión a GPT-5.4 mini sin razonamiento extendido, detalle alto y salida JSON estricta. Modelo configurable. No se afirma precisión ni latencia medidas: la clave de servidor está configurada.
- SQLite D1 para registros y análisis temporales, R2 para fotos. Tokens de análisis ligados a la imagen y de un solo uso; el cliente no puede imponer la clasificación. Límite de consultas de IA por ventana y origen.
- WebSockets: el servidor local aislado difunde al guardar; el backend cloud responde a sincronización cada 5 segundos para compartir datos entre instancias sin depender de memoria de un proceso.

## Construcción y comprobaciones

`pnpm build`: compila React y lo empaqueta en un Worker ESM con sus assets. `.openai/hosting.json` conserva el Site y declara `DB`/`BUCKET`. Las migraciones están en `drizzle/` y se aplican durante la publicación. `pnpm db:generate` genera nuevas migraciones; no editar las aplicadas.

`node verify.mjs`: flujo local HTTP, validación y rechazo de foto, tokens, clasificación derivada, persistencia SQLite y difusión WS (OpenAI simulado sólo en el proceso de prueba).

`node verify-cloud.mjs`: API Worker, migración SQLite real con adaptador D1, persistencia entre clientes, fotos con adaptador R2, tokens, chat sin clave y detección de estados.

`node scripts/validate-cloud.mjs`: artefacto ESM y bindings. La comprobación desplegada se registra al terminar la publicación.

## Documentación

- [Google Maps](MAPS_SETUP.md)
- [OpenAI y fotografía](AI_SETUP.md)
- La selección de prueba es determinista y balanceada por municipio. La siembra es idempotente y conserva observaciones reales. Las imágenes clasificadas como no evaluables se excluyen de las muestras registradas.
- Fotografías: `public/demo/SOURCES.md`
- Colonias AMG y alcance del catálogo: `public/data/COLONIAS.md`
- Límites de estados: `public/data/STATE_BOUNDARIES.md`

Las fotos y el color sólo permiten describir apariencia, no certificar potabilidad ni inferir contaminantes, causas o valores de laboratorio. Los datos de prueba se identifican en mapa, historial, resumen y chat.

## Cobertura nacional

El buscador de ciudad o municipio incluye 2,478 municipios y demarcaciones de las 32 entidades, a partir del servicio oficial INEGI (Marco Geoestadístico diciembre de 2025, consultado el 29 de octubre de 2026). Permite buscar sin acentos por nombre, estado o clave. La cobertura se limita a México.

Los datos de prueba se muestran únicamente en Guadalajara. Sus nueve municipios mantienen el catálogo de colonias existente. Fuera de ese catálogo, la selección encuadra el municipio y los nuevos aportes se guardan a nivel municipal: no se inventan colonias ni se afirma contar con sus límites. Los centros de encuadre se calcularon desde la extensión oficial del municipio y no ubican al usuario ni a su muestra. Véase `public/data/MUNICIPIOS.md`.

El chat de consultas fue retirado. La IA se conserva únicamente para la evaluación de fotografías.

## Análisis de Panorama

`POST /api/panorama-summary` calcula en servidor estadísticas de ciudad/municipio, estado y colonia seleccionada de los últimos 30 días hasta la fecha del mapa. OpenAI Responses genera un solo párrafo; no se envían fotos, notas ni preguntas libres. Usa `OPENAI_MODEL` y la clave de servidor existente. El resultado se reutiliza durante 5 minutos si las estadísticas no cambian. El texto distingue datos de prueba y aportes reales; no certifica potabilidad. La interfaz incluye aviso de IA y no inventa un resumen cuando faltan datos.

Las fotos no evaluables no se aceptan y no generan registros. Los análisis antiguos con estado no evaluable también se rechazan al guardar. `node verify-summary.mjs` comprueba ámbitos, fechas, datos enviados, caché y errores sin llamar a OpenAI.

## Carga diferida de muestras

Las fixtures se generan sólo en el servidor (`server/demo-reports.mjs`), fuera del bundle del navegador. `GET /api/reports?city=gdl&view=index` entrega metadatos compactos de esa ciudad y únicamente la foto más reciente por zona. `GET /api/reports?city=gdl&zone=<id>` obtiene el historial completo de la colonia consultada. El cliente conserva hasta 12 historiales y aborta peticiones al cambiar de ámbito.

La sincronización usa `/live?city=gdl&view=index`. Si no cambió el índice, recibe `{"type":"unchanged"}` para mantener la conexión sin reenviar registros. Los clientes antiguos conservan la respuesta completa de `/api/reports` y `/live` sin parámetros. Fotos con IntersectionObserver y cartografía por segmentos visibles. `node verify-coverage60.mjs` valida cobertura, imágenes, contratos de índice/detalle, idempotencia y conservación de aportes reales.

### Imágenes de prueba externas
Las respuestas HTTP y WebSocket transforman exclusivamente fotos con `demo: true` y ruta `/demo/user/agua-XX.jpeg` a `https://josueomarm22.sg-host.com/`. `src/lib/demoImages.js` contiene la correspondencia explícita con los 25 nombres originales de WhatsApp; se comprobó que cada archivo remoto coincide byte por byte (SHA-256) con su imagen local. Se conserva por ello la clasificación visual de las muestras existentes. Los registros almacenados y los originales locales se conservan. No se migran ni reescriben las fotos reales: nuevas subidas continúan en el bucket actual y se sirven por `/media/:id`. El índice compacto sólo admite fotos locales o las 25 URLs de prueba conocidas; la carga diferida sigue activa.
