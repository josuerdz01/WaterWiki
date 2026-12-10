# WaterWiki en AWS Amplify

Esta rama adapta la versión local publicada en `feature/waterwiki-publicada` de `josuerdz01/WaterWiki`, cuyo build fue contrastado byte por byte con waterwiki.nicelemur6.chatgpt.site para iniciar un registro real independiente. No importa ni siembra datos del prototipo. Conserva el desarrollo local y el Worker anterior; `build:amplify` produce el despliegue de AWS.

## Arquitectura

- Amplify Hosting sirve React y un servidor Node 22 empaquetado según su deployment specification.
- DynamoDB conserva reportes y el análisis realizado por servidor. La tabla de reportes tiene recuperación a un punto en el tiempo. Otra tabla conserva tickets de análisis y contadores con TTL en segundos.
- S3 privado, cifrado y con versiones conserva las fotografías. El servidor entrega las imágenes que el usuario autoriza publicar. No hay credenciales de S3 en el navegador.
- Secrets Manager conserva la clave de OpenAI. El rol de compute sólo tiene permisos sobre los recursos de esta instalación. Ese rol se asigna exclusivamente a la rama publicada, sin previews.
- Cada fotografía se analiza antes de publicar. Su ticket está ligado al hash de la foto y se consume en una transacción. El estado enviado por el navegador no determina la clasificación. Reintentar un guardado devuelve el registro existente.
- El cliente sincroniza por HTTP cada 15 segundos y al regresar a la pestaña. No depende de WebSockets ni de un disco local efímero en Amplify.

## Conectar la Mac

Requiere Git, Node 22.13+ y npm, AWS CLI v2.32+ y `gh` autenticado con acceso al repositorio. La copia de trabajo de esta entrega incluye una CLI oficial extraída y verificada en `work/aws-cli`; esa herramienta y las sesiones no se suben a Git. En otra Mac, instala la CLI oficial de AWS y los scripts usarán `aws` desde PATH.

Desde esta carpeta:

```sh
./scripts/aws-local login --region us-east-1
./scripts/aws-local sts get-caller-identity --region us-east-1
gh auth status
npm ci
```

`aws-local` guarda el perfil `waterwiki` y la sesión en `work/aws/`, ignorado por Git, con permisos privados. No modifica la configuración global de AWS. La región inicial es `us-east-1`; puedes usar `WATERWIKI_REGION` para otro destino compatible con Amplify Hosting compute.

## Preparar y publicar

```sh
npm run verify:aws
node scripts/deploy-aws.mjs --provision
node scripts/deploy-aws.mjs --status
```

Repite `--status` hasta `CREATE_COMPLETE`. La plantilla está en `infra/aws-resources.json`. Crear recursos en AWS puede generar cargos por uso; el límite diario de IA no es un presupuesto de AWS ni de OpenAI. Las tablas, el bucket y el secreto usan `Retain`: borrar el stack no borra esos datos.

Configura `OPENAI_API_KEY` en el entorno local o en un archivo local ignorado; nunca en una variable `VITE_`. El siguiente comando carga el archivo sin imprimir el valor y envía la clave a Secrets Manager:

```sh
node scripts/configure-aws.mjs --env-file .env.local
```

La clave debe tener acceso al modelo de visión configurado y cuota disponible. Los modelos pueden ajustarse en las variables de la rama de Amplify (`OPENAI_MODEL`, `OPENAI_VISION_MODEL`).

Publica la rama revisada de Git antes de conectar Amplify:

```sh
git push -u origin feature/aws-amplify
node scripts/deploy-aws.mjs --hosting
```

El script verifica que el commit local coincida con la rama remota. Utiliza la sesión local de `gh` para conectar el repositorio y no imprime ni guarda su token. Si GitHub exige instalar la app de AWS Amplify, autorízala para este repositorio y vuelve a ejecutar el comando. Si necesitas un token específico para Amplify, proporciónalo mediante `AMPLIFY_GITHUB_ACCESS_TOKEN`, nunca en argumentos del comando.

Configura la clave de navegador de Google Maps, restringida al dominio exacto de la nueva app y a Maps JavaScript API:

```sh
node scripts/configure-aws.mjs --maps-config /ruta/a/maps-config.json
node scripts/deploy-aws.mjs --redeploy
node scripts/deploy-aws.mjs --status
```

También se puede proporcionar `VITE_GOOGLE_MAPS_API_KEY` en el entorno. Sólo los identificadores de recursos y la clave pública de Google entran en el build; la clave de OpenAI se lee en tiempo de ejecución desde Secrets Manager. `.aws-deploy.json` guarda los identificadores y el estado local del despliegue y está ignorado por Git.

## Verificación antes de abrir la recolección

`GET /api/health` comprueba acceso a ambas tablas, al bucket y al secreto. Devuelve 503 hasta que OpenAI y una clave de Maps estén configurados. La existencia de una clave no comprueba su cuota, permisos de modelo ni las restricciones de referrer de Google; comprueba el mapa en el dominio publicado y una aportación real con consentimiento antes de invitar participantes.

`GET /api/reports` debe comenzar con `[]`. El backend sólo expone registros `demo: false`. `build:amplify` elimina las fotos de demo y su configuración antigua del artefacto, y el estado inicial del cliente está vacío.

Las pruebas `npm run verify:aws` usan servicios simulados y HTTP real en localhost: cubren consentimiento, clasificación derivada, tickets, concurrencia, reintentos, persistencia compartida, límites y contratos de AWS. No prueban una llamada real a OpenAI. Las comprobaciones originales continúan con `npm run build`, `node verify.mjs` y `node verify-cloud.mjs`.

## Operación

- Límite inicial: 20 solicitudes de IA por ventana de cinco minutos por origen de red, más 100 solicitudes totales por día UTC compartidas entre análisis y resúmenes de panorama. `WATERWIKI_DAILY_AI_LIMIT` permite ajustar el total; requiere reconstrucción. El límite compartido se mantiene aunque cambie la instancia o el cliente manipule encabezados de red.
- Se conservan las rutas `/explorar`, `/panorama` y `/como-funciona`, el catálogo nacional y las colonias aportadas mediante Google Maps. Las colonias comunitarias se conservan como entidades separadas de las muestras en DynamoDB.
- No hay cuentas de participantes en la versión base: los aportes son públicos tras confirmación, no se verifica identidad. No se certifica que una foto corresponda a una colonia ni la potabilidad del agua. Esto debe considerarse al interpretar el registro.
- Los reportes incluyen la versión y fecha del consentimiento y del análisis. No se guardan coordenadas del usuario ni su IP en el reporte. Las notas y fotografías son públicas: la interfaz pide evitar personas y datos personales.
- Para retirar un reporte, localiza su `id` en DynamoDB, toma la ruta `report.photo`, elimina el registro y las versiones del objeto correspondiente en S3. La entrega de imágenes puede permanecer en caché hasta una hora. No hay panel de moderación en esta rama.
- Para auditoría, consulta los jobs de Amplify y los eventos de CloudFormation. No imprimas claves ni cuerpos de fotos en logs.
- La consulta de reportes sigue todas las páginas de DynamoDB; antes de un volumen grande conviene añadir paginación de la interfaz y consultas por zona. La instalación inicial usa un índice compartido.
- No se migra el historial del prototipo, ni se cambia o elimina su hosting. El stack y dominio nuevos conservan datos separados.

Documentación de AWS: [manifest de despliegue](https://docs.aws.amazon.com/amplify/hosting/userguide/ssr-deployment-specification.html), [rol de compute](https://docs.aws.amazon.com/amplify/hosting/userguide/amplify-SSR-compute-role.html), [inicio de sesión local](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-sign-in.html).
