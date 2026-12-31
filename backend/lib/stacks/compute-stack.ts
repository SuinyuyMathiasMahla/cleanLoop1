import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaNodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as fs from 'fs';
import * as path from 'path';
import { Construct } from 'constructs';
import { functionDefaults } from '../lambda-defaults';

export interface ComputeStackProps extends cdk.StackProps {
  stage: string;
  reportsTable: dynamodb.Table;
  usersTable: dynamodb.Table;
  tasksTable: dynamodb.Table;
  taskAssignmentsTable: dynamodb.Table;
  notificationsTable: dynamodb.Table;
  mediaBucket: s3.Bucket;
  userPool: cognito.UserPool;
  sesFromEmail: string;
}

export class ComputeStack extends cdk.Stack {
  public readonly reportsHandler: lambda.Function;
  public readonly tasksHandler: lambda.Function;
  public readonly crewHandler: lambda.Function;
  public readonly notificationsHandler: lambda.Function;

  constructor(scope: Construct, id: string, props: ComputeStackProps) {
    super(scope, id, props);

    const {
      stage,
      reportsTable,
      usersTable,
      tasksTable,
      taskAssignmentsTable,
      notificationsTable,
      mediaBucket,
      userPool,
      sesFromEmail,
    } = props;

    // Read at runtime through getSecret (lambda/shared/secrets.ts). Created by hand once
    // per stage; when it is missing, geocoding is skipped.
    const geocodingKey = secretsmanager.Secret.fromSecretNameV2(
      this,
      'GeocodingApiKey',
      `cleanloop/${stage}/google-geocoding-api-key`,
    );

    // The town places are looked up in, until each organisation has its own
    const serviceArea = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../config/service-area.json'), 'utf8'),
    ) as { name: string; regionCode: string; languageCode: string };

    const commonEnv = {
      REPORTS_TABLE: reportsTable.tableName,
      USERS_TABLE: usersTable.tableName,
      CREW_TABLE: usersTable.tableName,
      TASKS_TABLE: tasksTable.tableName,
      TASK_ASSIGNMENTS_TABLE: taskAssignmentsTable.tableName,
      NOTIFICATIONS_TABLE: notificationsTable.tableName,
      MEDIA_BUCKET: mediaBucket.bucketName,
      USER_POOL_ID: userPool.userPoolId,
      SES_FROM_EMAIL: sesFromEmail,
      STAGE: stage,
      GEOCODING_SECRET_NAME: geocodingKey.secretName,
      GEOCODING_AREA: serviceArea.name,
      GEOCODING_REGION: serviceArea.regionCode,
      GEOCODING_LANGUAGE: serviceArea.languageCode,
      MAX_AUTO_ASSIGN_DISTANCE_KM: process.env.MAX_AUTO_ASSIGN_DISTANCE_KM ?? '25',
    };

    const lambdaDir = path.join(__dirname, '../../lambda');

    // SLA values live in one data file, which the preview stand-in reads too, until
    // admins can change them in the portal (S14, SCRUM-30).
    const sla = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../config/sla.json'), 'utf8'),
    ) as { reportAssignmentMinutes: number };

    // How close in place and time a repeat report must be to join an open one, and how far
    // away an admin is offered other open reports to merge
    const grouping = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../config/grouping.json'), 'utf8'),
    ) as { radiusMetres: number; windowHours: number; mergeRadiusMetres: number };

    // The app keeps the same number in frontend/mobile/src/config/photos.json
    const photos = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../config/photos.json'), 'utf8'),
    ) as { maxPerReport: number };

    // -- Reports Handler -------------------------------------------------------
    this.reportsHandler = new lambdaNodejs.NodejsFunction(this, 'ReportsHandler', {
      functionName: `cleanloop-reports-${stage}`,
      ...functionDefaults,
      entry: path.join(lambdaDir, 'reports/handler.ts'),
      handler: 'handler',
      environment: {
        ...commonEnv,
        GROUP_RADIUS_METRES: String(grouping.radiusMetres),
        GROUP_WINDOW_HOURS: String(grouping.windowHours),
        MERGE_RADIUS_METRES: String(grouping.mergeRadiusMetres),
        MAX_REPORT_PHOTOS: String(photos.maxPerReport),
      },
      timeout: cdk.Duration.seconds(29),
      memorySize: 256,
    });

    geocodingKey.grantRead(this.reportsHandler);
    reportsTable.grantReadWriteData(this.reportsHandler);
    usersTable.grantReadWriteData(this.reportsHandler);
    tasksTable.grantReadWriteData(this.reportsHandler);
    // Automatic assignment writes the task's assignment item in the same transaction
    taskAssignmentsTable.grantReadWriteData(this.reportsHandler);
    // Read and delete too: deleting an account removes the person's notifications
    notificationsTable.grantReadWriteData(this.reportsHandler);
    mediaBucket.grantPut(this.reportsHandler);
    mediaBucket.grantRead(this.reportsHandler);
    mediaBucket.grantDelete(this.reportsHandler);
    this.reportsHandler.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['events:PutEvents'],
        resources: ['*'],
      }),
    );
    // Automatic assignment emails the crew member it chooses
    this.reportsHandler.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ses:SendEmail', 'ses:SendRawEmail'],
        resources: ['*'],
      }),
    );
    // DELETE /profile removes the citizen's own sign-in
    this.reportsHandler.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['cognito-idp:AdminDeleteUser'],
        resources: [userPool.userPoolArn],
      }),
    );

    // Assigns a new report right away, outside the request that created it
    new events.Rule(this, 'ReportCreatedAssignmentRule', {
      ruleName: `cleanloop-report-created-assignment-${stage}`,
      eventBus: events.EventBus.fromEventBusName(
        this,
        'CleanLoopEventBus',
        `cleanloop-events-${stage}`,
      ),
      eventPattern: { source: ['cleanloop.reports'], detailType: ['ReportCreated'] },
      targets: [new targets.LambdaFunction(this.reportsHandler)],
    });

    // Every minute, so a report missed by the immediate assignment on creation still meets
    // the 60-second upload-to-assignment target (NFR-003). Scheduled rules cost nothing;
    // the 43,200 Lambda runs a month sit inside the free tier.
    new events.Rule(this, 'PendingReportAutoAssignmentRule', {
      ruleName: `cleanloop-pending-report-assignment-${stage}`,
      schedule: events.Schedule.rate(cdk.Duration.minutes(1)),
      targets: [new targets.LambdaFunction(this.reportsHandler)],
    });

    // -- Tasks Handler ---------------------------------------------------------
    this.tasksHandler = new lambdaNodejs.NodejsFunction(this, 'TasksHandler', {
      functionName: `cleanloop-tasks-${stage}`,
      ...functionDefaults,
      entry: path.join(lambdaDir, 'tasks/handler.ts'),
      handler: 'handler',
      environment: commonEnv,
      timeout: cdk.Duration.seconds(29),
      memorySize: 256,
    });

    tasksTable.grantReadWriteData(this.tasksHandler);
    taskAssignmentsTable.grantReadWriteData(this.tasksHandler);
    reportsTable.grantReadWriteData(this.tasksHandler);
    usersTable.grantReadData(this.tasksHandler);
    notificationsTable.grantWriteData(this.tasksHandler);
    mediaBucket.grantPut(this.tasksHandler);
    mediaBucket.grantRead(this.tasksHandler);
    mediaBucket.grantDelete(this.tasksHandler);
    this.tasksHandler.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ses:SendEmail', 'ses:SendRawEmail'],
        resources: ['*'],
      }),
    );

    // -- Crew Handler ----------------------------------------------------------
    this.crewHandler = new lambdaNodejs.NodejsFunction(this, 'CrewHandler', {
      functionName: `cleanloop-crew-${stage}`,
      ...functionDefaults,
      entry: path.join(lambdaDir, 'crew/handler.ts'),
      handler: 'handler',
      environment: commonEnv,
      timeout: cdk.Duration.seconds(29),
      memorySize: 256,
    });

    geocodingKey.grantRead(this.crewHandler);
    usersTable.grantReadWriteData(this.crewHandler);
    this.crewHandler.addToRolePolicy(
      new iam.PolicyStatement({
        actions: [
          'cognito-idp:AdminCreateUser',
          'cognito-idp:AdminAddUserToGroup',
          'cognito-idp:AdminRemoveUserFromGroup',
          'cognito-idp:AdminDeleteUser',
          'cognito-idp:AdminGetUser',
          'cognito-idp:AdminSetUserPassword',
          'cognito-idp:ListUsers',
          'cognito-idp:ListUsersInGroup',
          'cognito-idp:GetGroup',
          'cognito-idp:CreateGroup',
        ],
        resources: [userPool.userPoolArn],
      }),
    );

    // -- Notifications Handler -------------------------------------------------
    this.notificationsHandler = new lambdaNodejs.NodejsFunction(this, 'NotificationsHandler', {
      functionName: `cleanloop-notifications-${stage}`,
      ...functionDefaults,
      entry: path.join(lambdaDir, 'notifications/handler.ts'),
      handler: 'handler',
      environment: commonEnv,
      timeout: cdk.Duration.seconds(29),
      memorySize: 256,
    });

    notificationsTable.grantReadWriteData(this.notificationsHandler);
    usersTable.grantReadData(this.notificationsHandler);

    // -- Email Reminder Handler (Scheduled) ------------------------------------
    const emailReminderHandler = new lambdaNodejs.NodejsFunction(this, 'EmailReminderHandler', {
      functionName: `cleanloop-email-reminder-${stage}`,
      ...functionDefaults,
      entry: path.join(lambdaDir, 'email-reminder/handler.ts'),
      handler: 'handler',
      environment: commonEnv,
      timeout: cdk.Duration.seconds(60),
      memorySize: 256,
    });

    tasksTable.grantReadWriteData(emailReminderHandler);
    usersTable.grantReadData(emailReminderHandler);
    notificationsTable.grantWriteData(emailReminderHandler);
    emailReminderHandler.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ['ses:SendEmail', 'ses:SendRawEmail'],
        resources: ['*'],
      }),
    );

    new events.Rule(this, 'EmailReminderRule', {
      ruleName: `cleanloop-email-reminder-${stage}`,
      schedule: events.Schedule.rate(cdk.Duration.minutes(30)),
      targets: [new targets.LambdaFunction(emailReminderHandler)],
    });

    // -- SLA Watchdog (Scheduled) ----------------------------------------------
    // Every minute: reports pending past their SLA and tasks past their due time are
    // escalated to admins once. 43,200 runs a month sit inside the Lambda free tier.
    const slaWatchdogHandler = new lambdaNodejs.NodejsFunction(this, 'SlaWatchdogHandler', {
      functionName: `cleanloop-sla-watchdog-${stage}`,
      ...functionDefaults,
      entry: path.join(lambdaDir, 'sla-watchdog/handler.ts'),
      handler: 'handler',
      environment: {
        ...commonEnv,
        SLA_REPORT_ASSIGNMENT_MINUTES: String(sla.reportAssignmentMinutes),
      },
      timeout: cdk.Duration.seconds(50),
      memorySize: 256,
    });

    reportsTable.grantReadWriteData(slaWatchdogHandler);
    tasksTable.grantReadWriteData(slaWatchdogHandler);
    usersTable.grantReadData(slaWatchdogHandler);
    notificationsTable.grantWriteData(slaWatchdogHandler);

    new events.Rule(this, 'SlaWatchdogRule', {
      ruleName: `cleanloop-sla-watchdog-${stage}`,
      schedule: events.Schedule.rate(cdk.Duration.minutes(1)),
      targets: [new targets.LambdaFunction(slaWatchdogHandler)],
    });
  }
}
