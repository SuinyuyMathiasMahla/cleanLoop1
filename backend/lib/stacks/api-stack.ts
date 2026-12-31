import * as cdk from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { Construct } from 'constructs';

export interface ApiStackProps extends cdk.StackProps {
  stage: string;
  userPool: cognito.UserPool;
  userPoolClient: cognito.UserPoolClient;
  reportsHandler: lambda.Function;
  tasksHandler: lambda.Function;
  crewHandler: lambda.Function;
  notificationsHandler: lambda.Function;
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/**
 * API Gateway HTTP API (ADR 0001, section 2): $1.00 per million requests instead of
 * $3.50, and Cognito tokens checked by the built-in JWT authorizer, so no authorizer
 * function. The paths are the REST API's, unchanged; request validation is in the
 * handlers (lambda/shared/validation.ts).
 */
export class ApiStack extends cdk.Stack {
  public readonly apiUrl: string;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    const { stage, userPool, userPoolClient } = props;

    const api = new apigwv2.HttpApi(this, 'CleanLoopHttpApi', {
      apiName: `cleanloop-api-${stage}`,
      // The stage below keeps the old `/<stage>/` prefix, so only the host changes
      createDefaultStage: false,
      corsPreflight: {
        allowOrigins: ['*'],
        allowMethods: [apigwv2.CorsHttpMethod.ANY],
        allowHeaders: ['Content-Type', 'Authorization', 'X-Amz-Date', 'X-Amz-Security-Token'],
        maxAge: cdk.Duration.hours(1),
      },
    });

    // ID tokens from the app client; API Gateway checks the signature, expiry, issuer and
    // audience, and passes the claims to the function.
    const authorizer = new HttpJwtAuthorizer(
      'CognitoJwtAuthorizer',
      `https://cognito-idp.${this.region}.amazonaws.com/${userPool.userPoolId}`,
      {
        authorizerName: `cleanloop-jwt-${stage}`,
        jwtAudience: [userPoolClient.userPoolClientId],
        identitySource: ['$request.header.Authorization'],
      },
    );
    const publicRoute = new apigwv2.HttpNoneAuthorizer();

    // One invoke permission per function rather than one per route, which keeps each
    // function's resource policy small as routes are added.
    const integration = (name: string, fn: lambda.IFunction) =>
      new HttpLambdaIntegration(name, fn, {
        payloadFormatVersion: apigwv2.PayloadFormatVersion.VERSION_2_0,
        scopePermissionToRoute: false,
      });
    const reports = integration('ReportsIntegration', props.reportsHandler);
    const tasks = integration('TasksIntegration', props.tasksHandler);
    const crew = integration('CrewIntegration', props.crewHandler);
    const notifications = integration('NotificationsIntegration', props.notificationsHandler);

    const routes: apigwv2.HttpRoute[] = [];
    const route = (
      method: Method,
      path: string,
      target: HttpLambdaIntegration,
      access: 'signed-in' | 'public' = 'signed-in',
    ) =>
      routes.push(
        ...api.addRoutes({
          path,
          methods: [apigwv2.HttpMethod[method]],
          integration: target,
          authorizer: access === 'public' ? publicRoute : authorizer,
        }),
      );

    // ── /cities ───────────────────────────────────────────────────────────────
    // Asked on the first launch, before anyone has an account
    route('GET', '/cities', reports, 'public');

    // ── /reports ──────────────────────────────────────────────────────────────
    route('POST', '/reports', reports);
    route('GET', '/reports', reports);
    route('POST', '/reports/guest', reports, 'public');
    route('GET', '/reports/public', reports, 'public');
    route('GET', '/reports/public/authenticated', reports);
    route('GET', '/reports/mine', reports);
    // Asked once per report, before it is sent, by citizens and guests alike
    route('GET', '/reports/nearby', reports, 'public');
    // Signed-in uploads need a token. Guests get their own route, throttled below and
    // checked again when the report is created.
    route('GET', '/reports/presigned-upload', reports);
    route('GET', '/reports/guest/presigned-upload', reports, 'public');
    route('GET', '/reports/{reportId}', reports);
    route('PATCH', '/reports/{reportId}', reports);
    route('DELETE', '/reports/{reportId}', reports);
    route('GET', '/reports/{reportId}/status', reports, 'public');
    route('PATCH', '/reports/{reportId}/status', reports);

    // ── /tasks ────────────────────────────────────────────────────────────────
    route('POST', '/tasks', tasks);
    route('GET', '/tasks', tasks);
    route('GET', '/tasks/mine', tasks);
    route('GET', '/tasks/{taskId}', tasks);
    route('PATCH', '/tasks/{taskId}', tasks);
    route('DELETE', '/tasks/{taskId}', tasks);
    route('PATCH', '/tasks/{taskId}/status', tasks);
    route('GET', '/tasks/{taskId}/evidence-upload', tasks);
    route('GET', '/tasks/{taskId}/evidence-photos', tasks);
    route('DELETE', '/tasks/{taskId}/evidence-photos', tasks);

    // ── /crew ─────────────────────────────────────────────────────────────────
    route('POST', '/crew', crew);
    route('GET', '/crew', crew);
    route('GET', '/crew/{userId}', crew);
    route('PATCH', '/crew/{userId}', crew);
    route('DELETE', '/crew/{userId}', crew);

    // ── /notifications ────────────────────────────────────────────────────────
    route('GET', '/notifications', notifications);
    route('POST', '/notifications', notifications);
    route('POST', '/notifications/send', notifications);
    route('POST', '/notifications/read-all', notifications);
    route('POST', '/notifications/register-push-token', notifications);
    route('DELETE', '/notifications/{notificationId}', notifications);
    route('PATCH', '/notifications/{notificationId}/read', notifications);

    // ── /profile ──────────────────────────────────────────────────────────────
    route('GET', '/profile', reports);
    route('PATCH', '/profile', reports);
    route('DELETE', '/profile', reports);

    // ── Stage ─────────────────────────────────────────────────────────────────
    const apiStage = new apigwv2.HttpStage(this, 'Stage', {
      httpApi: api,
      stageName: stage,
      autoDeploy: true,
    });

    // The public guest routes share a small budget, so one caller cannot flood uploads.
    // Per-caller limits need WAF on CloudFront, deferred until abuse appears.
    const guestThrottle = { throttlingRateLimit: 2, throttlingBurstLimit: 10 };
    (apiStage.node.defaultChild as apigwv2.CfnStage).routeSettings = {
      'GET /reports/guest/presigned-upload': guestThrottle,
      'POST /reports/guest': guestThrottle,
      'GET /reports/nearby': { throttlingRateLimit: 5, throttlingBurstLimit: 20 },
    };
    // Route settings name routes, so the stage must come after them
    apiStage.node.addDependency(...routes);

    // ── Outputs ───────────────────────────────────────────────────────────────
    this.apiUrl = `${api.apiEndpoint}/${stage}/`;

    new cdk.CfnOutput(this, 'ApiUrlOutput', {
      value: this.apiUrl,
      description: 'CleanLoop HTTP API URL (same paths as the old REST API)',
    });
  }
}
