import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as rules from './rules';

describe('broadcast recipients', () => {
  it('sends to one role in both spellings', () => {
    assert.deepEqual(rules.recipientRoles('all_citizens'), ['CITIZEN', 'citizen']);
    assert.deepEqual(rules.recipientRoles('all_crew'), ['CREW', 'crew']);
  });

  it('sends to every role otherwise', () => {
    const everyone = ['CITIZEN', 'citizen', 'CREW', 'crew', 'ADMIN', 'admin'];
    assert.deepEqual(rules.recipientRoles('all'), everyone);
    assert.deepEqual(rules.recipientRoles(undefined), everyone);
  });
});

describe('who may change a notification', () => {
  it('lets the owner and admins change it, and nobody else', () => {
    const notification = { userId: 'u1' };
    assert.equal(rules.canManage(notification, { userId: 'u1', isAdmin: false }), true);
    assert.equal(rules.canManage(notification, { userId: 'a1', isAdmin: true }), true);
    assert.equal(rules.canManage(notification, { userId: 'u2', isAdmin: false }), false);
  });
});

describe('messages', () => {
  it('needs a title and a message to broadcast', () => {
    assert.deepEqual(rules.parseBroadcast({ title: 'Hi' }), {
      error: 'title and message are required',
    });
    assert.deepEqual(rules.parseBroadcast({ title: 'Hi', message: 'Cleanup Saturday' }), {
      title: 'Hi',
      message: 'Cleanup Saturday',
      type: 'general',
      referenceId: null,
      recipients: undefined,
    });
  });

  it('needs a user, a title and a message to send to one person', () => {
    assert.ok('error' in rules.parseTargeted({ title: 'Hi', message: 'x' }));
    const message = rules.parseTargeted({ userId: 'u1', title: 'Hi', message: 'x' });
    assert.ok(!('error' in message));
    assert.equal(message.type, 'info');
  });

  it('stores a message unread, with body and message both set', () => {
    const item = rules.messageItem(
      { title: 'Hi', message: 'x', type: 'general', referenceId: null },
      'u1',
      'n1',
      '2026-12-09T10:00:00.000Z',
    );
    assert.deepEqual(item, {
      notificationId: 'n1',
      userId: 'u1',
      title: 'Hi',
      body: 'x',
      message: 'x',
      type: 'general',
      referenceId: null,
      read: false,
      createdAt: '2026-12-09T10:00:00.000Z',
      // Expires 90 days later through DynamoDB's time to live (ADR 0002)
      expiresAt: Date.parse('2027-03-09T10:00:00.000Z') / 1000,
    });
  });

  it('records the broadcast in the admin sent log, already read', () => {
    const log = rules.sentLogItem(
      { title: 'Hi', message: 'x', type: 'general', referenceId: null },
      'a1',
      'all_crew',
      12,
      'n2',
      'now',
    );
    assert.equal(log.type, 'sent_log');
    assert.equal(log.sentCount, 12);
    assert.equal(log.read, true);
  });

  it('adds the fields the apps read to each list item', () => {
    assert.deepEqual(rules.toListItem({ notificationId: 'n1', createdAt: 't', sentCount: 3 }), {
      notificationId: 'n1',
      createdAt: 't',
      sentCount: 3,
      id: 'n1',
      sentAt: 't',
      totalCount: 3,
    });
  });

  it('accepts a push token only as a non-empty string', () => {
    assert.equal(rules.isPushToken('ExponentPushToken[abc]'), true);
    assert.equal(rules.isPushToken(''), false);
    assert.equal(rules.isPushToken(42), false);
  });
});
