import { Stack, StackProps, Duration, CfnOutput } from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as path from 'path';

/**
 * Stack serverless: un Lambda (bundling via esbuild, incluye
 * compiled-rules.json y las dependencias de @chokko-dmn/rules-runtime y
 * @chokko-dmn/feel-core) expuesto detras de una API Gateway HTTP API.
 */
export class RulesStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const decisionFn = new NodejsFunction(this, 'DecisionHandler', {
      entry: path.join(__dirname, '..', 'src', 'lambda', 'handler.ts'),
      handler: 'handler',
      runtime: Runtime.NODEJS_24_X,
      memorySize: 256,
      timeout: Duration.seconds(10),
      bundling: {
        minify: true,
        sourceMap: true
      }
    });

    const httpApi = new HttpApi(this, 'RulesHttpApi', {
      apiName: 'chokko-dmn-rules-api'
    });

    const lambdaIntegration = new HttpLambdaIntegration('RulesIntegration', decisionFn);

    httpApi.addRoutes({
      path: '/decisions/{decision}',
      methods: [HttpMethod.POST],
      integration: lambdaIntegration
    });

    // Portal de documentacion del API (HTML), generado a partir de compiled-rules.json
    httpApi.addRoutes({
      path: '/portal',
      methods: [HttpMethod.GET],
      integration: lambdaIntegration
    });

    httpApi.addRoutes({
      path: '/',
      methods: [HttpMethod.GET],
      integration: lambdaIntegration
    });

    new CfnOutput(this, 'ApiUrl', { value: httpApi.apiEndpoint });
    new CfnOutput(this, 'PortalUrl', { value: `${httpApi.apiEndpoint}/portal` });
  }
}
