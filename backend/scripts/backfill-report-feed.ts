// One-off migration (SCRUM-61): sets feed = "REPORT" on every existing report, so it
// appears in FeedIndex, which the admin list and the public feed now read instead of
// scanning. A scan is acceptable here because this runs once, by hand.
//
// Usage, after deploying the storage stack, with AWS credentials for the account:
//   pnpm tsx scripts/backfill-report-feed.ts dev            (dry run: counts only)
//   pnpm tsx scripts/backfill-report-feed.ts dev --write    (sets the attribute)
// Safe to run twice: reports that already have feed are skipped.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  ScanCommand,
  ScanCommandOutput,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';

const FEED_PARTITION = 'REPORT';
const stage = process.argv[2];
const shouldWrite = process.argv.includes('--write');
if (!stage || stage.startsWith('--')) {
  console.error('Usage: pnpm tsx scripts/backfill-report-feed.ts <stage> [--write]');
  process.exit(1);
}

const reportsTable = `cleanloop-reports-${stage}`;
const ddb = DynamoDBDocumentClient.from(new DynamoDBClient({}));

async function main() {
  let missing = 0;
  let skipped = 0;
  let lastKey: ScanCommandOutput['LastEvaluatedKey'];
  do {
    const page: ScanCommandOutput = await ddb.send(
      new ScanCommand({
        TableName: reportsTable,
        ProjectionExpression: 'reportId, feed, createdAt, #s',
        ExpressionAttributeNames: { '#s': 'status' },
        ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
      }),
    );
    for (const report of page.Items ?? []) {
      // Repeats have no feed on purpose: the lists show the report they repeat
      if (report.feed || report.status === 'duplicate') continue;
      if (!report.createdAt) {
        // FeedIndex sorts on createdAt; a report without it cannot be listed there
        console.warn(`Report ${report.reportId} has no createdAt; skipped`);
        skipped += 1;
        continue;
      }
      missing += 1;
      if (shouldWrite) {
        await ddb.send(
          new UpdateCommand({
            TableName: reportsTable,
            Key: { reportId: report.reportId },
            UpdateExpression: 'SET feed = :feed',
            ConditionExpression: 'attribute_exists(reportId)',
            ExpressionAttributeValues: { ':feed': FEED_PARTITION },
          }),
        );
      }
    }
    lastKey = page.LastEvaluatedKey;
  } while (lastKey);

  console.log(
    `${shouldWrite ? 'Set' : 'Would set'} feed on ${missing} reports in ${reportsTable}` +
      (skipped ? `; ${skipped} skipped` : ''),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
