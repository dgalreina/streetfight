import { fileURLToPath } from 'node:url';
import { App, CfnOutput, Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import { Architecture, FunctionUrlAuthType, HttpMethod, InvokeMode, Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { StringParameter } from 'aws-cdk-lib/aws-ssm';

// Lo que piensa Haiku en la web: una Lambda para las órdenes del cabecilla y otra para lo que van diciendo, cada una con su dirección.
// La clave de Anthropic es la de trainer, que ya está en SSM; la de Google es solo de este juego, y la de la voz de reserva, la de trainer. La de ElevenLabs, la voz de Xemini, es de este juego.

const raiz = fileURLToPath(new URL('..', import.meta.url));
const ORIGEN = 'https://dgalreina.github.io';
const CLAVE = '/trainer/anthropic-api-key';
const CLAVE_VOZ = '/streetfight/gemini-api-key';
const CLAVE_CHIRP = '/trainer/google-tts-api-key';
const CLAVE_ELEVEN = '/streetfight/elevenlabs-api-key';

const pila = new Stack(new App(), 'StreetfightStack', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'eu-west-1' },
});

const comun = {
  projectRoot: raiz,
  depsLockFilePath: `${raiz}package-lock.json`,
  runtime: Runtime.NODEJS_22_X,
  architecture: Architecture.ARM_64,
  memorySize: 512,
  bundling: { minify: true },
};
const cors = { allowedOrigins: [ORIGEN], allowedMethods: [HttpMethod.GET, HttpMethod.POST], allowedHeaders: ['content-type'], maxAge: Duration.hours(24) };
const registro = (nombre: string) => new LogGroup(pila, nombre, { retention: RetentionDays.TWO_WEEKS, removalPolicy: RemovalPolicy.DESTROY });
const clave = StringParameter.fromSecureStringParameterAttributes(pila, 'ClaveAnthropic', { parameterName: CLAVE });
const claveVoz = StringParameter.fromSecureStringParameterAttributes(pila, 'ClaveGoogle', { parameterName: CLAVE_VOZ });
const claveChirp = StringParameter.fromSecureStringParameterAttributes(pila, 'ClaveChirp', { parameterName: CLAVE_CHIRP });
const claveEleven = StringParameter.fromSecureStringParameterAttributes(pila, 'ClaveEleven', { parameterName: CLAVE_ELEVEN });

const mando = new NodejsFunction(pila, 'Mando', { ...comun, entry: `${raiz}servidor/lambda.ts`, timeout: Duration.seconds(10), environment: { ORIGEN, CLAVE }, logGroup: registro('Registro') });
clave.grantRead(mando);
new CfnOutput(pila, 'Direccion', { value: mando.addFunctionUrl({ authType: FunctionUrlAuthType.NONE, cors }).url });

const frases = new NodejsFunction(pila, 'Frases', { ...comun, entry: `${raiz}servidor/lambda-frases.ts`, timeout: Duration.seconds(30), environment: { ORIGEN, CLAVE, CLAVE_VOZ, CLAVE_CHIRP, CLAVE_ELEVEN }, logGroup: registro('RegistroFrases') });
clave.grantRead(frases);
claveVoz.grantRead(frases);
claveChirp.grantRead(frases);
claveEleven.grantRead(frases);
// Va entregando cada frase en cuanto tiene voz.
new CfnOutput(pila, 'DireccionFrases', { value: frases.addFunctionUrl({ authType: FunctionUrlAuthType.NONE, cors, invokeMode: InvokeMode.RESPONSE_STREAM }).url });
