# Crea una versión de WaterWiki para tu país

WaterWiki está configurado actualmente para México. Esta invitación es para crear una implementación independiente desde un fork del repositorio público, con tus propias fuentes y servicios.

Repositorio: https://github.com/josuerdz01/WaterWiki
Crear un fork: https://github.com/josuerdz01/WaterWiki/fork

## 1. Crea tu repositorio

Crea un fork desde tu cuenta de GitHub y clona tu copia. Consulta las instrucciones y dependencias de la versión que hayas copiado. Trabaja en una rama propia y mantén la atribución del proyecto y las licencias que correspondan.

## 2. Sustituye la configuración territorial

La versión mexicana usa catálogos de entidades, municipios y colonias, con identificadores estables asociados a cada muestra. Para otro país necesitas reemplazar esos catálogos por tus divisiones administrativas, ciudades y barrios. Revisa los módulos de datos, búsquedas, geolocalización y fuentes cartográficas de tu versión del repositorio. No basta con cambiar el nombre del país en la interfaz.

Utiliza polígonos de fuentes oficiales o abiertas con licencia compatible. Conserva procedencia, fecha, cobertura y claves originales. No conviertas centros puntuales o códigos postales en límites inventados. Explica los lugares donde todavía falte cartografía.

## 3. Conserva una carga eficiente

Divide la geometría en segmentos espaciales. Carga primero un índice pequeño y solicita únicamente los segmentos que intersecten la vista. Limita concurrencia y caché; retira geometrías fuera de pantalla y evita solicitudes en cola que ya no sean necesarias. Carga los catálogos por ciudad o municipio y las fotografías cuando se acerquen a la vista.

## 4. Adapta la experiencia

Ajusta idioma, formatos de fecha, zona horaria, nombres territoriales, orígenes de las muestras e instrucciones de fotografía a tu contexto. Revisa accesibilidad, móvil y escritorio.

La evaluación por fotografía describe apariencia, color, turbidez y partículas visibles. No identifica contaminantes ni determina potabilidad. Conserva esta distinción y enlaza fuentes de salud pública apropiadas para tu país.

## 5. Configura tus propios servicios

Prepara tus claves de mapas y de análisis, base de datos y almacenamiento de fotografías. Mantén secretos en el servidor y aplica las restricciones que correspondan a las claves de uso en navegador. Usa recursos propios: un fork no debe reutilizar la base de datos, las credenciales, los datos de prueba ni la identidad de despliegue de la instancia mexicana sin revisarlos.

Valida el flujo de selección, foto, evaluación, confirmación, persistencia e histórico con datos de prueba identificados. Publica tu instancia y documenta las limitaciones de cobertura.
