import * as http from 'http';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';
import { handler } from '../lambda/handler';

const PORT = Number(process.env.PORT ?? 3000);
const DECISION_ROUTE = /^\/decisions\/([^/]+)$/;

/**
 * Servidor HTTP local que reutiliza el mismo handler que corre en AWS Lambda
 * (packages/api/src/lambda/handler.ts), simulando el evento de API Gateway
 * (rawPath, metodo HTTP y pathParameters). Permite levantar y probar el
 * "ejecutable" de decisiones -y su portal de documentacion- sin necesidad
 * de desplegar nada en AWS.
 *
 * Uso:
 *   npx ts-node src/local/server.ts        (modo desarrollo)
 *   node dist/src/local/server.js          (despues de `npm run build`)
 *
 * Prueba:
 *   GET  http://localhost:3000/portal      (documentacion del API)
 *   curl -X POST http://localhost:3000/decisions/Discount \
 *     -H "Content-Type: application/json" \
 *     -d "{\"Customer Status\": \"Gold\", \"Order Size\": 650}"
 */
const server = http.createServer((req, res) => {
  const rawPath = (req.url ?? '/').split('?')[0];
  const method = req.method ?? 'GET';
  const decisionMatch = DECISION_ROUTE.exec(rawPath);

  const chunks: Buffer[] = [];
  req.on('data', chunk => chunks.push(chunk));
  req.on('end', async () => {
    const body = Buffer.concat(chunks).toString('utf-8');
    const event = {
      rawPath,
      requestContext: { http: { method } },
      pathParameters: decisionMatch ? { decision: decisionMatch[1] } : undefined,
      body: body || undefined
    } as unknown as APIGatewayProxyEventV2;

    try {
      const result: APIGatewayProxyResultV2 = await handler(event);
      const { statusCode = 200, headers = {}, body: resBody = '' } = result as any;
      res.writeHead(statusCode, headers);
      res.end(resBody);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: (err as Error).message }));
    }
  });
});

server.listen(PORT, () => {
  console.log(`Chokko DMN rules API escuchando en http://localhost:${PORT}`);
  console.log(`Portal:   GET  http://localhost:${PORT}/portal`);
  console.log(`Modelos:  GET  http://localhost:${PORT}/models`);
  console.log(`Decidir:  POST http://localhost:${PORT}/models/{modelo}/decisions/{decision}`);
  console.log(`(compat): POST http://localhost:${PORT}/decisions/{decision}`);
});
