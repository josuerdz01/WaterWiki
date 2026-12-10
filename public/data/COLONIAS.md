# Colonias del Área Metropolitana de Guadalajara

Fuente: [IIEG · Información Sociodemográfica por Colonia, INE 2024](https://iieg.gob.mx/ns/?page_id=881). [Archivo original](https://iieg.gob.mx/ns/wp-content/uploads/2024/11/SHAPEColonias20202024.zip).

Se incluyen **todos los 2,335 registros** del archivo en los nueve municipios del [AMG definidos por IMEPLAN](https://www.imeplan.mx/area-metropolitana-de-guadalajara): Guadalajara 292; Zapopan 770; San Pedro Tlaquepaque 276; Tonalá 356; Tlajomulco de Zúñiga 379; El Salto 113; Juanacatlán 27; Ixtlahuacán de los Membrillos 56; Zapotlanejo 66. Incluye colonias y otros tipos de asentamiento conforme al campo Tipo de la fuente. No se eliminan registros por nombres repetidos.

Esta cobertura es completa **respecto de esa edición**, no un inventario actualizado en tiempo real. Nuevos desarrollos o nombres vecinales pueden no figurar. Los límites son los publicados en esa fuente, no una certificación jurídica ni datos de calidad del agua. No se usan códigos postales como polígonos de colonia.

GEOCOL se conserva como sourceId. El .prj original indica UTM 13N WGS84 (EPSG:32613); se transforma a WGS84 longitud/latitud (EPSG:4326), con simplificación de 2 metros que preserva topología y coordenadas a seis decimales. Los centros son puntos interiores de cada geometría. El manifiesto JSON conserva conteos y SHA-256 del ZIP original.

Los identificadores anteriores de siete colonias se conservan donde existe coincidencia. Los reportes del antiguo punto Lafayette (101) se consultan bajo Americana (100), conforme al polígono de esta fuente. No se elimina ningún aporte. Las fotografías y fechas de prueba siguen siendo escenarios ficticios, separados de observaciones reales.

Reproducción: descargar y descomprimir el ZIP en `work/iieg`, instalar `pyshp`, `shapely` y `pyproj` en el entorno de Python, y ejecutar `scripts/geography/import-colonias.py` desde la raíz del proyecto. El script exige el conteo de esta versión y genera catálogo, GeoJSON y manifiesto. `node verify-geography.mjs` comprueba correspondencia uno a uno, municipios, puntos interiores, referencias históricas y contexto del chat.

## CDMX: polígonos ADIP
Fuente: Agencia Digital de Innovación Pública, catálogo de colonias, CC BY 4.0.
https://datos.cdmx.gob.mx/dataset/catalogo-de-colonias-datos-abiertos
Recurso: 026b42d3-a609-44c7-a83d-22b2150caffc. Incluye 1,543 polígonos.

## Monterrey metropolitano: colonias 2020
Fuente de los polígonos: capa pública Colonias 2020, RMGIR / Proyecto Mesoamérica.
https://rmgir.proyectomesoamerica.org/server/rest/services/DGPC/Colonias2020/MapServer/1
Corte de la cartografía: 2020. No se presenta como delimitación catastral vigente.
Los códigos municipales electorales difieren de INEGI: la asignación por nombre se
contrastó espacialmente con el Marco Geoestadístico de INEGI, diciembre 2025:
https://gaia.inegi.org.mx/wscatgeo/v2/geo/mgem/19

Ambas capas se simplifican con tolerancia de 2 m preservando topología, se convierten
a EPSG:4326 y usan puntos interiores representativos sólo para centrar la vista.
No se generaron contornos artificiales a partir de círculos o coordenadas aisladas.
Metadatos, cobertura y hash de fuente: colonias-cdmx-source.json y colonias-mty-source.json.

## Cobertura nacional: INEGI DCAH 2025 Integrado

Fuente: [Delimitación de colonias y otros asentamientos humanos 2025 · INEGI](https://www.inegi.org.mx/app/biblioteca/ficha.html?upc=794551163078). El archivo integrado contiene 79,775 registros y representa las 32 entidades. INEGI advierte que no abarca todas las localidades del país.

Se incorporan 69,777 polígonos adicionales en 1,163 municipios. Se conservan los catálogos existentes de los municipios metropolitanos de GDL, MTY y CDMX, con sus identificadores y aportes, evitando superponer dos fuentes para la misma cobertura municipal. No se inventan límites donde no hay geometría publicada. En total, las fuentes integradas contienen 77,819 polígonos.

La proyección original Mexico ITRF2008 LCC se transforma a EPSG:4326. Se simplifica a 3 metros preservando topología, anillos interiores y multipolígonos. Las claves originales CVEGEO y fechas de actualización se conservan. El manifiesto `national/source.json` documenta procedencia, SHA-256 del ZIP integrado, conteos y excepciones. No hubo registros descartados por geometría o clave inválida en esta importación.

El cliente solicita un catálogo por municipio. La cartografía se divide en 8,877 segmentos nacionales, con un máximo de 120 polígonos por archivo. Primero se consulta un índice nacional pequeño, después sólo los índices estatales que intersectan la vista y los segmentos visibles. Los polígonos nacionales se solicitan a partir del zoom 11. Hay cuatro descargas concurrentes como máximo y una caché de 48 segmentos; se omiten solicitudes en cola que ya quedaron fuera de la vista. La publicación sirve los datos comprimidos con gzip.

Reproducción: extraer `00_integrado.zip` de la descarga nacional en `work/national/integrado`, instalar `pyshp`, `shapely` y `pyproj` en `work/gislibs`, ejecutar `python3 scripts/geography/import-national-colonias.py` y `node scripts/geography/validate-national.mjs`. Los archivos originales de trabajo no se publican.
