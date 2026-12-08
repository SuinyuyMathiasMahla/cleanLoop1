import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { reportsApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { Button } from '@/ui/Button';
import { Banner, Sheet } from '@/ui/blocks';
import { Icon, Press, T } from '@/ui/core';
import { useTheme } from '@/theme/theme';
import { font, radius } from '@/theme/tokens';
import { timeAgo, useT } from '@/i18n';
import { AnyReport, reportIdOf } from '@/utils/reports';

interface Comment {
  commentId: string;
  name: string;
  text: string;
  createdAt: string;
}

/** Thanks and comments on a report, with the comment thread in a sheet. */
export function ReportSocial({ report }: { report: AnyReport }) {
  const c = useTheme();
  const tr = useT();
  const user = useAuthStore((s) => s.user);
  const [liked, setLiked] = useState(!!report.likedByMe);
  const [count, setCount] = useState(report.likeCount ?? 0);
  const [comments, setComments] = useState<Comment[]>((report.comments as Comment[]) ?? []);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    setLiked(!!report.likedByMe);
    setCount(report.likeCount ?? 0);
    setComments((report.comments as Comment[]) ?? []);
  }, [report.likedByMe, report.likeCount, report.comments]);

  async function toggle() {
    if (!user) return setMsg(tr.reports.signInToReact);
    const id = reportIdOf(report);
    const prev = { liked, count };
    setLiked(!liked);
    setCount(Math.max(0, count + (liked ? -1 : 1)));
    try {
      const { data } = await reportsApi.toggleLike(id);
      setLiked(data.liked);
      setCount(data.likeCount);
    } catch {
      setLiked(prev.liked);
      setCount(prev.count);
      setMsg(tr.common.error);
    }
  }

  async function send() {
    if (!user) return setMsg(tr.reports.signInToReact);
    if (!text.trim()) return;
    setSending(true);
    try {
      const { data } = await reportsApi.addComment(reportIdOf(report), text.trim());
      const added = (data as { comment?: Comment }).comment;
      if (added) setComments((list) => [...list, added]);
      setText('');
    } catch {
      setMsg(tr.common.error);
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={styles.row}>
        <Press
          onPress={toggle}
          accessibilityRole="button"
          accessibilityState={{ selected: liked }}
          accessibilityLabel={`${tr.reports.like}, ${tr.reports.likes(count)}`}
          style={[styles.pill, { backgroundColor: liked ? c.primary : c.surface }]}
        >
          <Icon name={liked ? 'heartOn' : 'heart'} size={20} color={liked ? c.onPrimary : c.ink} />
          <T v="label" color={liked ? c.onPrimary : c.ink}>
            {count}
          </T>
        </Press>
        <Press
          onPress={() => setOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={tr.reports.comments(comments.length)}
          style={[styles.pill, { backgroundColor: c.surface }]}
        >
          <Icon name="chat" size={20} />
          <T v="label">{tr.reports.comments(comments.length)}</T>
        </Press>
      </View>
      {msg ? <Banner text={msg} onPress={() => setMsg('')} /> : null}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={tr.reports.comments(comments.length)}
      >
        <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 14 }}>
          {comments.length === 0 ? (
            <T v="small" muted>
              {tr.reports.noComments}
            </T>
          ) : (
            comments.map((cm) => (
              <View key={cm.commentId}>
                <T v="label">
                  {cm.name}{' '}
                  <T v="caption" muted>
                    {timeAgo(tr, cm.createdAt)}
                  </T>
                </T>
                <T v="small">{cm.text}</T>
              </View>
            ))
          )}
        </ScrollView>
        <View style={[styles.compose, { borderColor: c.line }]}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={tr.reports.commentPlaceholder}
            placeholderTextColor={c.muted}
            accessibilityLabel={tr.reports.commentPlaceholder}
            style={[styles.input, { color: c.ink }]}
            maxLength={500}
          />
          <Button
            label={tr.reports.send}
            small
            onPress={send}
            state={sending ? 'loading' : 'idle'}
            disabled={!text.trim()}
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  pill: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  compose: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingLeft: 16,
    paddingRight: 6,
    marginTop: 16,
    minHeight: 52,
  },
  input: { flex: 1, fontFamily: font.regular, fontSize: 16, minHeight: 44 },
});
