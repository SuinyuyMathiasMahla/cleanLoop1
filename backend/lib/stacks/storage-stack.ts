import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

export interface StorageStackProps extends cdk.StackProps {
  stage: string;
}

export class StorageStack extends cdk.Stack {
  public readonly reportsTable: dynamodb.Table;
  public readonly usersTable: dynamodb.Table;
  public readonly tasksTable: dynamodb.Table;
  public readonly taskAssignmentsTable: dynamodb.Table;
  public readonly notificationsTable: dynamodb.Table;
  public readonly mediaBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: StorageStackProps) {
    super(scope, id, props);

    const { stage } = props;

    // Browser origins allowed to upload and read media: the admin portal and the mobile
    // web build. Native apps do not use CORS. Comma-separated in MEDIA_CORS_ORIGINS; every
    // origin is allowed outside prod while it is unset, and prod refuses to deploy without it.
    const corsOrigins = (process.env.MEDIA_CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);
    if (corsOrigins.length === 0) {
      if (stage === 'prod') {
        throw new Error('Set MEDIA_CORS_ORIGINS (the admin portal and web app origins) for prod');
      }
      corsOrigins.push('*');
    }

    // ── ReportsTable ──────────────────────────────────────────────────────────
    this.reportsTable = new dynamodb.Table(this, 'ReportsTable', {
      tableName: `cleanloop-reports-${stage}`,
      partitionKey: { name: 'reportId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: stage === 'prod' ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      pointInTimeRecovery: stage === 'prod',
    });

    this.reportsTable.addGlobalSecondaryIndex({
      indexName: 'StatusIndex',
      partitionKey: { name: 'status', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Guest reports have no submittedBy, so they stay out of this index
    this.reportsTable.addGlobalSecondaryIndex({
      indexName: 'SubmitterIndex',
      partitionKey: { name: 'submittedBy', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.reportsTable.addGlobalSecondaryIndex({
      indexName: 'LocationIndex',
      partitionKey: { name: 'ward', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Every report stores feed = "REPORT", so the admin list and the public feed read all
    // reports newest first without a scan (R6, R7). One partition is fine at pilot volume.
    this.reportsTable.addGlobalSecondaryIndex({
      indexName: 'FeedIndex',
      partitionKey: { name: 'feed', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Short codes guests type to track a report (R9). Sparse: older reports have no code.
    this.reportsTable.addGlobalSecondaryIndex({
      indexName: 'TrackingIndex',
      partitionKey: { name: 'trackingCode', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.KEYS_ONLY,
    });

    // ── UsersTable ────────────────────────────────────────────────────────────
    this.usersTable = new dynamodb.Table(this, 'UsersTable', {
      tableName: `cleanloop-users-${stage}`,
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: stage === 'prod' ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      pointInTimeRecovery: stage === 'prod',
    });

    this.usersTable.addGlobalSecondaryIndex({
      indexName: 'EmailIndex',
      partitionKey: { name: 'email', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Admins, citizens or crew without a scan (access patterns U3 to U6). Keyed on role
    // alone: citizens and admins are stored without a status, and a missing sort key
    // would leave them out of the index.
    this.usersTable.addGlobalSecondaryIndex({
      indexName: 'RoleIndex',
      partitionKey: { name: 'role', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Everyone whose home zone is a zone, for "new report in your area" (FR-028, ADR 0002).
    // Sparse: users without a zone stay out of it.
    this.usersTable.addGlobalSecondaryIndex({
      indexName: 'ZoneIndex',
      partitionKey: { name: 'zoneId', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // ── TasksTable ────────────────────────────────────────────────────────────
    this.tasksTable = new dynamodb.Table(this, 'TasksTable', {
      tableName: `cleanloop-tasks-${stage}`,
      partitionKey: { name: 'taskId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: stage === 'prod' ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      pointInTimeRecovery: stage === 'prod',
    });

    this.tasksTable.addGlobalSecondaryIndex({
      indexName: 'StatusIndex',
      partitionKey: { name: 'status', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'scheduledAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.tasksTable.addGlobalSecondaryIndex({
      indexName: 'CrewIndex',
      partitionKey: { name: 'crewLeadId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'scheduledAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Active tasks by due date, for the 24-hour reminder and the overdue alert (T6, T7)
    this.tasksTable.addGlobalSecondaryIndex({
      indexName: 'DueIndex',
      partitionKey: { name: 'status', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'dueAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // Tasks not started yet by their SLA start limit (BR-007), for the watchdog. Sparse:
    // tasks without a startBy stay out of it.
    this.tasksTable.addGlobalSecondaryIndex({
      indexName: 'StartIndex',
      partitionKey: { name: 'status', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'startBy', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // ── TaskAssignmentsTable ──────────────────────────────────────────────────
    // One item per crew member on a task, written with the task in a transaction, so a
    // crew member's tasks are a query instead of a contains() scan (T4, T5).
    this.taskAssignmentsTable = new dynamodb.Table(this, 'TaskAssignmentsTable', {
      tableName: `cleanloop-task-assignments-${stage}`,
      partitionKey: { name: 'taskId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: stage === 'prod' ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      pointInTimeRecovery: stage === 'prod',
    });

    this.taskAssignmentsTable.addGlobalSecondaryIndex({
      indexName: 'MemberIndex',
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'scheduledAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.KEYS_ONLY,
    });

    // ── NotificationsTable ────────────────────────────────────────────────────
    this.notificationsTable = new dynamodb.Table(this, 'NotificationsTable', {
      tableName: `cleanloop-notifications-${stage}`,
      partitionKey: { name: 'notificationId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: stage === 'prod' ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      // Notifications carry expiresAt, 90 days after creation (lambda/shared/retention.ts)
      timeToLiveAttribute: 'expiresAt',
    });

    this.notificationsTable.addGlobalSecondaryIndex({
      indexName: 'UserIndex',
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'createdAt', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    // ── S3 Media Bucket ───────────────────────────────────────────────────────
    this.mediaBucket = new s3.Bucket(this, 'MediaBucket', {
      bucketName: `cleanloop-media-${stage}-${cdk.Aws.ACCOUNT_ID}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      // SSE-KMS with the AWS-managed key; Bucket Keys keep KMS requests, and cost, near
      // zero (ADR 0002, section 6)
      encryption: s3.BucketEncryption.KMS_MANAGED,
      bucketKeyEnabled: true,
      removalPolicy: stage === 'prod' ? cdk.RemovalPolicy.RETAIN : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: stage !== 'prod',
      // Photos are completion evidence and, with consent, training data: they move to a
      // cheaper class after 90 days instead of being deleted (ADR 0002, section 6)
      lifecycleRules: [
        {
          id: 'media-to-glacier-ir-90d',
          transitions: [
            {
              storageClass: s3.StorageClass.GLACIER_INSTANT_RETRIEVAL,
              transitionAfter: cdk.Duration.days(90),
            },
          ],
        },
        {
          id: 'abort-incomplete-uploads-1d',
          abortIncompleteMultipartUploadAfter: cdk.Duration.days(1),
        },
      ],
      cors: [
        {
          allowedMethods: [s3.HttpMethods.PUT, s3.HttpMethods.GET, s3.HttpMethods.HEAD],
          allowedOrigins: corsOrigins,
          allowedHeaders: ['*'],
          maxAge: 3000,
        },
      ],
    });

    // Outputs
    new cdk.CfnOutput(this, 'ReportsTableName', { value: this.reportsTable.tableName });
    new cdk.CfnOutput(this, 'UsersTableName', { value: this.usersTable.tableName });
    new cdk.CfnOutput(this, 'TasksTableName', { value: this.tasksTable.tableName });
    new cdk.CfnOutput(this, 'TaskAssignmentsTableName', {
      value: this.taskAssignmentsTable.tableName,
    });
    new cdk.CfnOutput(this, 'NotificationsTableName', { value: this.notificationsTable.tableName });
    new cdk.CfnOutput(this, 'MediaBucketNameOutput', { value: this.mediaBucket.bucketName });
  }
}
