# Guía paso a paso: probar el editor DMN de Apache KIE y generar un ejecutable

## Ejemplo elegido

Se usó el modelo [example.dmn](example.dmn) con una decisión llamada **`Discount`** (descuento por compra), porque:

- Tiene **dos entradas** (`Customer Status`: texto, `Order Size`: número) y **una salida** (`Discount`: número), lo suficientemente simple para leerse de un vistazo.
- Usa una **tabla de decisión** con `hitPolicy UNIQUE` (la forma de modelado más común en DMN), combinando valores de texto (`"Bronze"`, `"Silver"`, `"Gold"`) y **rangos numéricos FEEL** (`< 100`, `[100..500]`, `> 500`), lo que ilustra bien las capacidades del editor de tablas.
- Es fácil de **probar por REST** una vez desplegado, porque solo requiere dos campos en el JSON de entrada.

Tabla de reglas del modelo:

| Customer Status | Order Size | Discount |
|---|---|---|
| Bronze | < 100 | 0 |
| Bronze | [100..500] | 5 |
| Bronze | > 500 | 10 |
| Silver | < 100 | 5 |
| Silver | [100..500] | 10 |
| Silver | > 500 | 15 |
| Gold | < 100 | 10 |
| Gold | [100..500] | 15 |
| Gold | > 500 | 20 |

## Requisitos previos

- VS Code con la extensión **"Business Automation Bundle"** (o "KIE Editors") instalada, para abrir `.dmn` con vista visual.
- Java 17+ y Maven 3.9+ si además quieres probar el modelo con un runtime Kogito/Quarkus (alternativa complementaria a la solución Node.js de este repositorio).
- Node.js 20+ para el compilador y runtime propios de este repositorio (ver [README.md](README.md)).

## Paso 1 — Abrir y revisar el modelo en el editor DMN

1. Abre [example.dmn](example.dmn) en VS Code con la extensión de KIE instalada. Debería mostrarse el diagrama con:
   - Dos nodos de **Input Data**: `Customer Status` y `Order Size`.
   - Un nodo de **Decision**: `Discount`, conectado a ambos inputs.
2. Haz doble clic en el nodo `Discount` para abrir la **tabla de decisión** con las 9 reglas descritas arriba.
3. Verifica visualmente que las columnas de entrada tengan los tipos `string` y `number`, y la columna de salida `Discount` sea `number`.

## Paso 2 — Probar el modelo dentro del propio editor

1. En el editor DMN, abre el panel **"Test Scenarios"** (o "DMN Runner" según la versión de la extensión).
2. Crea un escenario de prueba, por ejemplo:
   - `Customer Status = "Gold"`, `Order Size = 650` → resultado esperado `Discount = 20`.
3. Ejecuta el escenario y confirma que el resultado coincide con la tabla. Repite con otra combinación, por ejemplo `Silver` / `50` → `Discount = 5`.

Esto valida la lógica **sin necesidad de compilar nada todavía**.

## Paso 3 — Compilar y ejecutar el modelo con el motor propio de este repositorio

Este repositorio incluye un compilador y runtime propios en Node.js (ver [README.md](README.md)) que no dependen de ningún motor de reglas de terceros:

```bash
npm install
npm run build
npm run compile:example
```

Esto genera `packages/api/src/rules/compiled-rules.json` a partir de [example.dmn](example.dmn).

## Paso 4 — Probar el motor en local (sin AWS)

```bash
node -e "
const { RulesEngine } = require('./packages/rules-runtime/dist/index.js');
const rules = require('./packages/api/src/rules/compiled-rules.json');
const engine = new RulesEngine(rules);
console.log(engine.evaluate({ 'Customer Status': 'Gold', 'Order Size': 650 }, 'Discount')); // 20
"
```

## Paso 5 — Desplegar el ejecutable como servicio serverless en AWS

```bash
cd packages/api
npx cdk bootstrap   # solo la primera vez por cuenta/región
npm run deploy
```

## Paso 6 — Probar el ejecutable desplegado con `curl`

```bash
curl -X POST "$API_URL/decisions/Discount" \
  -H "Content-Type: application/json" \
  -d '{"Customer Status": "Gold", "Order Size": 650}'
```

Respuesta esperada:

```json
{ "Discount": 20 }
```

Prueba también estas combinaciones para verificar toda la tabla:

| Petición (`Customer Status`, `Order Size`) | `Discount` esperado |
|---|---|
| `"Bronze"`, `50` | `0` |
| `"Bronze"`, `300` | `5` |
| `"Bronze"`, `600` | `10` |
| `"Silver"`, `50` | `5` |
| `"Silver"`, `300` | `10` |
| `"Silver"`, `600` | `15` |
| `"Gold"`, `50` | `10` |
| `"Gold"`, `300` | `15` |
| `"Gold"`, `600` | `20` |

## Resumen

1. Editaste visualmente la decisión `Discount` con el editor DMN de Apache KIE.
2. La validaste dentro del propio editor con Test Scenarios.
3. La compilaste con el compilador propio de este repositorio (`@chokko-dmn/dmn-compiler`) a un JSON de reglas ejecutable.
4. La ejecutaste con el runtime propio (`@chokko-dmn/rules-runtime`), primero en local y luego desplegada como Lambda + API Gateway en AWS, confirmando que los resultados coinciden con la tabla de decisión original.
