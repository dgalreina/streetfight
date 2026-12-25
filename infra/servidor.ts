import { fileURLToPath } from 'node:url';
import { App, CfnOutput, Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import { Architecture, FunctionUrlAuthType, HttpMethod, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';

// El cabecilla Haiku en la web: una Lambda con dirección propia. La clave es la de trainer, que ya está en SSM.

const raiz = fileURLToPath(new URL('..', import.meta.url));
const ORIGEN = 'https://dgalreina.github.io';
const CLAVE = '/trainer/anthropic-api-key';

const pila = new Stack(new App(), 'StreetfightStack', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'eu-west-1' },
});

const mando = new NodejsFunction(pila, 'Mando', {
  entry: `${raiz}servidor/lambda.ts`,
  projectRoot: raiz,
  depsLockFilePath: `${raiz}package-lock.json`,
  runtime: Runtime.NODEJS_22_X,
  architecture: Architecture.ARM_64,
  memorySize: 512,
  timeout: Duration.seconds(10),
  environment: { ORIGEN, CLAVE },
  bundling: { minify: true },
  logGroup: new LogGroup(pila, 'Registro', { retention: RetentionDays.TWO_WEEKS, removalPolicy: RemovalPolicy.DESTROY }),
});
StringParameter.fromSecureStringParameterAttributes(pila, 'ClaveAnthropic', { parameterName: CLAVE }).grantRead(mando);

const direccion = mando.addFunctionUrl({
  authType: FunctionUrlAuthType.NONE,
  cors: { allowedOrigins: [ORIGEN], allowedMethods: [HttpMethod.GET, HttpMethod.POST], allowedHeaders: ['content-type'], maxAge: Duration.hours(24) },
});
new CfnOutput(pila, 'Direccion', { value: direccion.url });
