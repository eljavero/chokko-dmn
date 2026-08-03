# Arquitectura Lambda — chokko-dmn

## Lambda vs Servidor Web local

### Local: servidor permanente

```
process arranca → Express escucha en :3000 → espera conexiones
     ↑
siempre corriendo, ocupa memoria/CPU aunque nadie haga requests
```

El proceso vive todo el tiempo. Pagas el servidor aunque esté idle.

---

### AWS Lambda: ejecución bajo demanda

```
request llega → AWS busca un contenedor disponible → ejecuta handler() → devuelve respuesta → contenedor queda en espera
```

**No hay servidor permanente.** Lambda es solo una **función** que AWS ejecuta cuando la llaman.

---

## El ciclo de vida de una invocación

```mermaid
sequenceDiagram
    participant Client
    participant APIGW as API Gateway
    participant AWS as AWS Lambda Service
    participant Container as Contenedor Node.js

    Client->>APIGW: POST /models/isr/decisions/ISR
    APIGW->>AWS: invoke handler

    alt Cold Start (primera vez o contenedor reciclado)
        AWS->>Container: inicializa Node.js runtime
        Container->>Container: ejecuta código de módulo (loadModels, registry, portalHtml)
        Note over Container: ~300-800ms extra
    end

    AWS->>Container: llama handler(event)
    Container->>Container: evalúa decisión
    Container->>APIGW: { statusCode: 200, body: "..." }
    APIGW->>Client: HTTP 200
```

---

## Cold Start vs Warm

| Situación | Qué ocurre |
|---|---|
| **Cold Start** | AWS levanta un nuevo contenedor, ejecuta todo el module-level code (`loadModels()`, `generatePortalHtml()`, etc.), luego llama `handler()` |
| **Warm** | El contenedor ya está vivo de un request anterior. AWS llama directamente `handler()`. El `registry` y `portalHtml` ya están en memoria |

> Por eso `loadModels()` está **fuera del handler** en `handler.ts`. Si estuviera dentro, recargaría todos los JSONs en cada request.

---

## Qué reemplaza al "servidor"

En local existe `src/local/server.ts` con Express escuchando en un puerto. En Lambda eso no existe. **API Gateway** hace el rol del servidor:

```
Local:
  curl → Express (server.ts) → handler lógico

AWS:
  curl → API Gateway → Lambda (handler.ts) → respuesta
```

API Gateway recibe el HTTP request, lo convierte a un objeto `APIGatewayProxyEventV2` y se lo pasa a la función. La función devuelve `{ statusCode, headers, body }` y API Gateway lo convierte de vuelta a HTTP.

---

## Rutas disponibles

| Método | Path | Acción |
|---|---|---|
| `GET` | `/` o `/portal` | HTML del portal de documentación |
| `GET` | `/models` | Lista todos los modelos cargados |
| `POST` | `/models/{modelo}/decisions/{decision}` | Evalúa una decisión en un modelo específico |
| `POST` | `/decisions/{decision}` | Compat: busca la decisión en todos los modelos |

### Ejemplo de evaluación

```bash
curl -X POST https://{api-id}.execute-api.us-east-1.amazonaws.com/models/isr-mensual/decisions/ISR \
  -H "Content-Type: application/json" \
  -d '{ "Ingreso Gravable": 25000 }'

# → 1020.69
```

---

## Infraestructura CDK (`packages/api/infra/rules-stack.ts`)

| Recurso | Configuración |
|---|---|
| Runtime | Node.js 24.x |
| Memoria | 256 MB |
| Timeout | 10 segundos |
| Bundle | esbuild (minify + sourcemap) |
| API Gateway | HTTP API (más barata que REST API) |

---

## Modelo de cobro

- **Local**: pagas el servidor 24/7.
- **Lambda**: pagas solo el tiempo de ejecución de `handler()` (en milisegundos) × número de requests. El primer **millón de invocaciones/mes es gratis**.

---

## Limitaciones importantes

| Limitación | Valor |
|---|---|
| Timeout máximo | 15 minutos (stack configurado a 10 s) |
| Memoria máxima | 10 GB (stack configurado a 256 MB) |
| Tamaño del bundle | 250 MB descomprimido |
| **Sin estado entre requests** | El contenedor puede reciclarse en cualquier momento |
| Sin filesystem persistente | `/tmp` existe pero se pierde al reciclar el contenedor |

---

## Consideración para actualizar reglas

Los archivos `*.json` de reglas compiladas están empaquetados **dentro del bundle** en `src/rules/`. Para actualizar reglas **sin redesplegar** el Lambda habría que:

1. Leerlos desde **S3** usando la variable de entorno `RULES_DIR`, o
2. Usar una **Lambda Layer** separada para los JSONs de reglas.