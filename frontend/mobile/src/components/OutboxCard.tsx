import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useOutboxStore } from '@/store/outboxStore';
import { useAuthStore } from '@/store/authStore';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/blocks';
import { Icon, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { font, space } from '@/theme/tokens';
import { timeAgo, typeLabel, useT } from '@/i18n';

/**
 * Reports saved on the phone for lack of signal, and the ones that have just gone
 * through. Shows nothing when there are neither, so it costs no space on a normal day.
 */
export function OutboxCard({ kind }: { kind: 'citizen' | 'guest' }) {
  const tr = useT();
  const c = useTheme();
  const me = useAuthStore((s) => s.user?.userId);
  const { items, sent, sending, flush, discard, dismissSent } = useOutboxStore();
  const mine = items.filter((i) =>
    kind === 'guest' ? i.kind === 'guest' : i.kind === 'citizen' && i.ownerId === me,
  );
  const done = sent.filter((s) => s.kind === kind);
  if (!mine.length && !done.length) return null;

  return (
    <View style={{ gap: space.md }}>
      {done.map((s) => (
        <Card key={s.id} tone="plain" style={styles.row}>
          <Icon name="checkCircleOn" size={24} color={c.ink} />
          <View style={{ flex: 1, gap: 2 }} accessibilityLiveRegion="polite">
            <T v="label">{tr.outbox.sentTitle}</T>
            <T v="small" muted>
              {tr.outbox.sentBody(s.address)}
            </T>
            {kind === 'guest' && s.ref ? (
              <T v="title" selectable style={{ marginTop: 4 }}>
                {tr.outbox.code(s.ref)}
              </T>
            ) : null}
          </View>
          <IconButton
            icon="close"
            variant="plain"
            label={tr.outbox.dismiss}
            onPress={() => dismissSent(s.id)}
          />
        </Card>
      ))}

      {mine.length ? (
        <Card style={{ gap: space.md }}>
          <View style={styles.row}>
            <Icon name="offline" size={24} color={c.ink} />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="label">{tr.outbox.waiting(mine.length)}</T>
              <T v="small" muted>
                {tr.outbox.waitingHint}
              </T>
            </View>
          </View>
          {mine.map((i) => (
            <View key={i.id} style={styles.item}>
              <View style={{ flex: 1, gap: 2 }}>
                <T v="small" style={{ fontFamily: font.semibold }} numberOfLines={1}>
                  {typeLabel(tr, i.payload.type === 'illegal_dumping' ? 'dumping' : 'overflow')}
                  {i.payload.address ? ` · ${i.payload.address}` : ''}
                </T>
                <T v="caption" muted>
                  {i.refused ? tr.outbox.refused : tr.outbox.savedAt(timeAgo(tr, i.createdAt))}
                </T>
              </View>
              {i.refused ? (
                <Button label={tr.outbox.remove} variant="tonal" onPress={() => discard(i.id)} />
              ) : null}
            </View>
          ))}
          <Button
            label={sending ? tr.outbox.sending : tr.outbox.tryNow}
            icon="refresh"
            variant="tonal"
            state={sending ? 'loading' : 'idle'}
            onPress={flush}
            full
          />
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
