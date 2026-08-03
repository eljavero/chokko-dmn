
<img src="img/chokko-logo.png"  style="width:30%;">

# Chokko DMN — Business Rules / Decision Management sobre DMN, Node.js y AWS Serverless

Solucion de gestion de reglas de negocio (decisions) que usa **Apache KIE™ DMN Editor**
unicamente como entorno de **modelado visual** (produce archivos `.dmn` estandar), y un
**motor propio en Node.js** para compilar y ejecutar esas reglas, sin depender en tiempo
de ejecucion de ningun runtime de terceros (Drools/Kogito, BRMS comercial, etc.).

## Arquitectura

```mermaid
flowchart LR
    A["Apache KIE DMN Editor<br/>(modelado visual)"] -->|"{rule}.dmn"| B["dmn-parser<br/>XML to AST JSON"]
    B --> C["dmn-compiler<br/>AST + FEEL to Rules JSON"]
    C --> D["{rule}.json<br/>(empaquetado en el Lambda)"]
    D --> E["rules-runtime<br/>(feel-core: motor FEEL propio)"]
    E --> F["AWS Lambda<br/>(api handler)"]
    F --> G["Amazon API Gateway<br/>(HTTP API)"]
    G --> H["Cliente REST"]
```

## Paquetes (monorepo, npm workspaces)

| Paquete | Responsabilidad | Se ejecuta en |
|---|---|---|
| `@chokko-dmn/feel-core` | Lexer, parser y evaluador de un **subconjunto pragmatico de FEEL** (literales, aritmetica, comparaciones, `and`/`or`/`not`, rangos, listas, funciones built-in). Sin dependencias externas. | Build-time y runtime |
| `@chokko-dmn/dmn-parser` | Parsea el XML de un archivo `.dmn` (estandar OMG DMN) a un AST JSON tipado (`inputData`, `decision`, `decisionTable`, `rule`...). Usa `fast-xml-parser` solo para tokenizar XML (no es un motor de reglas). | Build-time (CLI) |
| `@chokko-dmn/dmn-compiler` | Toma el AST del `dmn-parser`, parsea cada expresion FEEL con `feel-core` y genera un **JSON de reglas ejecutable** (`{rule}.json`), resolviendo el orden topologico de evaluacion entre decisiones. Expone un CLI `dmn-compile`. | Build-time (CLI / CI) |
| `@chokko-dmn/rules-runtime` | Motor de ejecucion: carga `{rule}.json` y evalua decisiones dado un contexto de entrada, aplicando la hit policy (`UNIQUE`, `FIRST`, `ANY`, `COLLECT`). Solo depende de `feel-core` en tiempo de ejecucion (no carga el parser XML). | Runtime (Lambda) |
| `@chokko-dmn/api` | Handler de AWS Lambda que expone el `rules-runtime` como REST API, mas el stack de **AWS CDK** (API Gateway HTTP API + Lambda) para el despliegue serverless. | AWS Lambda |

## Flujo de trabajo

1. **Modelar** la decision visualmente en el editor DMN de Apache KIE (extension VS Code, KIE Sandbox, etc.) y guardar el `.dmn` (ver [discount-rule.dmn](discount-rule.dmn) y [GUIA-KIE-DMN.md](GUIA-KIE-DMN.md)).
2. **Compilar los paquetes TypeScript** (solo la primera vez o tras cambios en el codigo):
   ```bash
   npm install
   npm run build
   ```
   Compila los 5 paquetes en orden: `feel-core` → `dmn-parser` → `dmn-compiler` → `rules-runtime` → `api`.
3. **Probar el runtime via CLI** (compila el `.dmn` y evalua el payload — sin servidor, sin AWS):
   ```bat
   bin\chokko-dmn compile discount-rule
   bin\chokko-dmn eval    discount-rule
   ```
   O con los scripts npm equivalentes:
   ```bash
   npm run compile -- discount-rule
   npm run eval    -- discount-rule
   ```
   Ver [CLI (`bin/chokko-dmn`)](#cli-binchokko-dmn) y [Convencion de archivos de prueba](#convencion-de-archivos-de-prueba).
4. **Levantar el entorno local completo como REST API** (mismo handler que corre en Lambda,
   servido con `http` nativo de Node — sin AWS, sin Docker):
   ```bash
   npm run start:local
   # Chokko DMN rules API escuchando en http://localhost:3000
   ```
   Y en otra terminal:
   ```bash
   curl -X POST http://localhost:3000/decisions/Discount \
     -H "Content-Type: application/json" \
     -d '{"Customer Status": "Gold", "Order Size": 650}'
   # 20
   ```
   El servidor local vive en [packages/api/src/local/server.ts](packages/api/src/local/server.ts)
   y reutiliza sin cambios el handler de [packages/api/src/lambda/handler.ts](packages/api/src/lambda/handler.ts).

5. **Ver el portal de documentacion del API** (generado automaticamente desde `{rule}.json`):
   ```
   http://localhost:3000/portal
   ```

### CLI (`bin/chokko-dmn`)

El archivo [bin/chokko-dmn.bat](bin/chokko-dmn.bat) es el punto de entrada unificado
para Windows. Agregar `{proyecto}\bin` al `PATH` permite usarlo desde cualquier
directorio sin prefijo.

| Comando | Descripcion |
|---|---|
| `chokko-dmn compile` | Compila todos los `.dmn` encontrados en `dmnDir` |
| `chokko-dmn compile discount-rule` | Compila solo `discount-rule.dmn` |
| `chokko-dmn eval` | Compila y evalua (auto-descubre el payload en `testsDir`) |
| `chokko-dmn eval discount-rule` | Compila y evalua esa regla especifica |
| `chokko-dmn help` | Muestra la ayuda |

```bat
chokko-dmn compile
chokko-dmn compile discount-rule
chokko-dmn eval
chokko-dmn eval    discount-rule
```

Los scripts `npm run compile` / `npm run eval` son equivalentes y siguen disponibles.

### Convencion de archivos de prueba

`npm run eval` se basa en una convencion de nombres para relacionar automaticamente
la regla DMN con su payload de prueba:

```
{dmnDir}/{rule-name}.dmn                 modelo DMN
{testsDir}/{rule-name}-payload.yaml      input de prueba
{outputDir}/{rule-name}.json             JSON compilado (generado automaticamente)
```

Los directorios `dmnDir`, `testsDir` y `outputDir` se leen de [chokko.config.json](chokko.config.json).
Por defecto (config local incluida en el repo):

```
discount-rule.dmn
tests/discount-rule-payload.yaml
packages/api/src/rules/discount-rule.json
```

**Formato del payload YAML** (ver [tests/discount-rule-payload.yaml](tests/discount-rule-payload.yaml)):

```yaml
# No requiere campo model — se deriva del nombre del archivo
decision: Discount      # opcional: si se omite se evaluan todas las decisiones
input:
  Customer Status: Gold
  Order Size: 650
```

**Ejecutar:**

```bash
npm run eval                    # auto-descubre *-payload.yaml en testsDir
npm run eval -- discount-rule   # especifica la regla por nombre
```

El script ([scripts/eval-dmn.js](scripts/eval-dmn.js)) compila solo el DMN
correspondiente y evalua el payload, sin tocar las demas reglas.

**Agregar una nueva regla:**
1. Crear el modelo: `{dmnDir}/mi-regla.dmn`
2. Crear el payload: `{testsDir}/mi-regla-payload.yaml`
3. Ejecutar: `npm run eval -- mi-regla`

Si la regla no existe o falta el payload, el CLI termina con `exit code 1`
y un mensaje de error descriptivo.

### Configuracion (`chokko.config.json` y `CHOKKO_HOME`)

Los directorios de trabajo se definen en `chokko.config.json`:

```json
{
  "dmnDir":    ".",                        
  "testsDir":  "tests",                    
  "outputDir": "packages/api/src/rules"    
}
```

La ubicacion del archivo de configuracion se controla con la variable de entorno
`CHOKKO_HOME`. Esto permite que los archivos `.dmn` y los payloads vivan
**fuera del repositorio** del proyecto:

| Escenario | Donde busca el config |
|---|---|
| `CHOKKO_HOME` no definido | `chokko.config.json` en la raiz del proyecto |
| `CHOKKO_HOME=/mis-reglas` | `/mis-reglas/chokko.config.json` |

**Definir `CHOKKO_HOME`** — tres opciones (de menor a mayor persistencia):

```powershell
# 1. Solo la sesion actual
$env:CHOKKO_HOME = "C:\mis-reglas"

# 2. Archivo .env en la raiz del proyecto (cargado automaticamente)
#    Copiar .env.example -> .env y descomentar la linea
CHOKKO_HOME=C:\mis-reglas

# 3. Variable de sistema Windows (permanente)
#    Win + R -> sysdm.cpl -> Opciones avanzadas -> Variables de entorno
```

El archivo [.env.example](.env.example) incluido en el repo sirve como plantilla.
`.env` esta en `.gitignore` y nunca se commitea.

**Ejemplo con `CHOKKO_HOME` externo** — todos los archivos de negocio fuera del proyecto:

```
C:\mis-reglas\
├── chokko.config.json
├── descuento-cliente.dmn
├── aprobacion-credito.dmn
└── tests\
    ├── descuento-cliente-payload.yaml
    └── aprobacion-credito-payload.yaml
```

`C:\mis-reglas\chokko.config.json`:
```json
{
  "dmnDir":    ".",
  "testsDir":  "tests",
  "outputDir": "packages/api/src/rules"
}
```

`C:\mis-reglas\tests\descuento-cliente-payload.yaml`:
```yaml
decision: Descuento
input:
  Estado Cliente: Gold
  Monto Pedido: 650
```

Con `.env` en la raiz del proyecto apuntando al directorio externo:
```dotenv
CHOKKO_HOME=C:\mis-reglas
```

```bash
npm run eval -- descuento-cliente
# Compilando C:\mis-reglas\descuento-cliente.dmn -> packages/api/src/rules/descuento-cliente.json
# Evaluando decision: Descuento
# 20
```

El proyecto en si no cambia — solo el `CHOKKO_HOME` determina que reglas se compilan y evaluan.

### Portal de documentacion del API (`/portal`)

El paquete `@chokko-dmn/api` incluye un generador de documentacion tipo "API portal"
([packages/api/src/portal/generatePortal.ts](packages/api/src/portal/generatePortal.ts))
que construye una pagina HTML autocontenida (sin dependencias externas, CSS inline)
a partir del `compiled-rules.json`. Se expone en la ruta `GET /portal` (y tambien en `GET /`),
tanto en el servidor local como en el Lambda desplegado en AWS.

Muestra:

- Los **inputs** del modelo (nombre y tipo).
- Cada **decision** con su tabla de reglas en formato legible (condiciones y salidas
  reconstruidas desde el AST FEEL con `stringifyExpr`/`stringifyUnaryTests` de `@chokko-dmn/feel-core`)
  y su hit policy.
- Un **ejemplo de `curl`** listo para copiar/pegar por cada decision.

Se regenera automaticamente cada vez que se ejecuta `npm run eval` o `npm run compile`,
sin necesidad de mantener HTML a mano.

### Probar la API con Thunder Client (VS Code)

Con el servidor local corriendo (`npm run start:local`), tambien se puede probar el endpoint
desde el editor usando la extension [Thunder Client](https://marketplace.visualstudio.com/items?itemName=rangav.vscode-thunder-client):

1. Instalar la extension **Thunder Client** desde el Marketplace de VS Code (icono de rayo en la barra lateral).
2. Abrir el panel Thunder Client y click en **New Request**.
3. Configurar la peticion:
   - Metodo: `POST`
   - URL: `http://localhost:3000/decisions/Discount`
   - Pestaña **Headers**: agregar `Content-Type: application/json`
   - Pestaña **Body** → `JSON`:
     ```json
     {
       "Customer Status": "Gold",
       "Order Size": 650
     }
     ```
4. Click en **Send**. La respuesta esperada es `200 OK` con el body `20` (el valor numerico del `Discount`).
5. Probar otros casos cambiando el body, por ejemplo:
   - `{"Customer Status": "Bronze", "Order Size": 50}` → `0`
   - `{"Customer Status": "Silver", "Order Size": 300}` → `10`
   - Un valor de `Customer Status` invalido o campos faltantes deberia responder `400` con un mensaje de error (`DecisionEvaluationError`).
6. Opcional: usar **Save** en Thunder Client para guardar la peticion en una **Collection**
   (por ejemplo `chokko-dmn`) y reutilizarla en futuras pruebas, o exportar la coleccion como JSON
   para compartirla con el equipo.

### Despliegue en AWS (opcional, diferido)

Por ahora el foco del proyecto es el **entorno local** — el despliegue a AWS queda listo
pero no se ejecuta hasta que se decida explicitamente:

```bash
cd packages/api
npx cdk bootstrap   # solo la primera vez por cuenta/region
npm run deploy
```

```bash
curl -X POST "$API_URL/decisions/Discount" \
  -H "Content-Type: application/json" \
  -d '{"Customer Status": "Gold", "Order Size": 650}'
# {"Discount": 20}
```

## Sobre la dependencia de terceros

El requisito de "no depender de tecnologia de terceros" se interpreta como: **no requerir
en produccion un motor de reglas/runtime BRMS de terceros** (Drools, Kogito, un BRMS
comercial, etc.). Si se usan dos librerias npm livianas y sin motor de ejecucion embebido:

- `fast-xml-parser`: solo tokeniza XML a JSON en build-time (CLI del compilador), no corre en el Lambda.
- `aws-cdk-lib` / `constructs`: Infraestructura como Codigo, no corren en el Lambda (son herramientas de despliegue).

El Lambda de produccion (`@chokko-dmn/api` + `@chokko-dmn/rules-runtime`) solo depende de
`@chokko-dmn/feel-core`, escrito integramente por este proyecto.

## Alcance del subconjunto FEEL soportado

`feel-core` implementa un subconjunto pragmatico de FEEL (no el 100% del spec OMG DMN 1.5):

- Literales: string, number, boolean, null.
- Operadores: `+ - * /`, comparaciones `= != < <= > >=`, logicos `and or not`.
- Listas `[1,2,3]`, rangos `[a..b]`, `(a..b]`, etc.
- Unary tests de tablas de decision: igualdad, comparacion, rango, listas (`,`), `not(...)`, `-` (cualquiera).
- Funciones built-in: `string`, `number`, `string length`, `upper case`, `lower case`, `substring`, `starts with`, `ends with`, `contains`, `list contains`, `count`, `sum`, `min`, `max`, `mean`, `date`, `now`.
- Nombres de variables con espacios (ej. `Customer Status`), resueltos por contexto conocido (inputs + decisiones previas).

No soportado (se puede extender en `feel-core` si se necesita): fechas/duraciones avanzadas,
`for`/`some`/`every`, contextos (`{ }`), path access (`.`), funciones definidas por el usuario (BKM).
