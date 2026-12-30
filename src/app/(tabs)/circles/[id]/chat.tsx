import { useFocusEffect, useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { ChevronLeft, Send } from 'lucide-react-native';
import { useCallback, useRef, useState, type ComponentRef } from 'react';
import {
  AppState,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/session';
import {
  useDeleteMessage,
  useMarkChatRead,
  useMessages,
  useSendMessage,
  type Message,
} from '@/features/chat/api';
import { threadRows, type ThreadRow } from '@/features/chat/thread';
import { useCircle, type CircleWithMembers } from '@/features/circles/api';
import { CircleBadge } from '@/features/circles/circle-badge';
import { CircleUnavailable } from '@/features/circles/circle-unavailable';
import { useToday } from '@/features/habits/use-today';
import { deviceTimezone } from '@/features/profile/api';
import { messageOf } from '@/lib/errors';
import { usePageTitle } from '@/lib/page-title';
import {
  accents,
  border,
  fonts,
  layout,
  radius,
  space,
  type AccentName,
} from '@/theme/tokens';
import { useIsWide, useTheme } from '@/theme/use-theme';

const MAX_LENGTH = 1000;
/** The message field is one line tall and grows to about five. */
const INPUT_MIN = 44;
const INPUT_MAX = 132;
/** How close to the end still counts as reading the latest messages. */
const NEAR_END = 80;
/** How often an open chat says it is still being read. */
const READ_EVERY_MS = 60_000;

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { circle, isPending } = useCircle(id);

  if (isPending) return <Screen title="" back={{ pathname: '/circles/[id]', params: { id } }} />;
  if (!circle) return <CircleUnavailable />;
  return <Chat circle={circle} />;
}

function Chat({ circle }: { circle: CircleWithMembers }) {
  const theme = useTheme();
  usePageTitle(`${circle.name} chat`);
  const wide = useIsWide();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const userId = useUserId();
  const timezone = deviceTimezone();
  const today = useToday(timezone);

  const messages = useMessages(circle.id);
  const send = useSendMessage(circle.id);
  const remove = useDeleteMessage();
  const { mutate: markRead } = useMarkChatRead();

  const [draft, setDraft] = useState('');
  // On the web a text area does not grow with what is typed, so it is sized here.
  const [inputHeight, setInputHeight] = useState(INPUT_MIN);
  const [selected, setSelected] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Message | null>(null);

  // Pages come newest first; the thread reads oldest first.
  const thread = (messages.data?.pages.flat() ?? []).slice().reverse();
  const rows = threadRows(thread, userId, timezone, today);
  const newest = thread[thread.length - 1]?.id;
  const tone = (circle.color in accents ? circle.color : 'sky') as AccentName;
  const back: Href = { pathname: '/circles/[id]', params: { id: circle.id } };

  // While the chat is in front of the person it counts as read: on opening,
  // when a message arrives, and every minute after that.
  useFocusEffect(
    useCallback(() => {
      const mark = () => {
        if (AppState.currentState !== 'background') markRead(circle.id);
      };
      mark();
      const timer = setInterval(mark, READ_EVERY_MS);
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') mark();
      });
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
      // `newest` is here so that a message arriving marks the chat read again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [circle.id, markRead, newest]),
  );

  // The thread stays at its end as it grows, unless the person scrolled up to read.
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const atEnd = useRef(true);
  const follow = () => {
    if (!atEnd.current) return;
    // A frame later, once the list knows its new height.
    requestAnimationFrame(() => scroller.current?.scrollToEnd({ animated: false }));
  };
  /** Notes whether the person has stopped at the end of the thread. */
  function settle({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = nativeEvent;
    atEnd.current = contentSize.height - contentOffset.y - layoutMeasurement.height < NEAR_END;
    last.current.offset = contentOffset.y;
  }
  // Where the thread stood when it last changed size: how tall it was, how
  // far down it was scrolled, and which message it began with.
  const last = useRef({ height: 0, offset: 0, oldest: undefined as string | undefined });
  const oldest = thread[0]?.id;
  function resized(height: number) {
    const was = last.current;
    // Earlier messages were added above: what was being read stays in place.
    if (was.oldest && oldest !== was.oldest && height > was.height) {
      scroller.current?.scrollTo({ y: was.offset + height - was.height, animated: false });
    } else {
      follow();
    }
    last.current = { ...was, height, oldest };
  }

  function submit() {
    const body = draft.trim();
    if (!body || send.isPending) return;
    atEnd.current = true;
    setDraft('');
    // The words come back if they could not be sent.
    send.mutate(body, { onError: () => setDraft((current) => current || body) });
  }

  const profiles = new Map(circle.members.map((member) => [member.user_id, member.profile]));

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.page, { backgroundColor: theme.bg }]}>
      <View
        style={[
          styles.column,
          { marginTop: insets.top, paddingHorizontal: wide ? space.xxl : space.lg },
        ]}>
        <View style={[styles.header, { paddingTop: wide ? space.xxl : space.lg }]}>
          <IconButton
            label="Back"
            icon={<ChevronLeft size={24} color={theme.text} strokeWidth={2.5} />}
            onPress={() => router.dismissTo(back)}
          />
          <CircleBadge emoji={circle.emoji} color={circle.color} size={44} />
          <View style={styles.headerText}>
            <AppText variant="heading" numberOfLines={1} accessibilityRole="header">
              {circle.name}
            </AppText>
            <AppText variant="small" soft>
              Chat · {circle.members.length} {circle.members.length === 1 ? 'member' : 'members'}
            </AppText>
          </View>
        </View>

        <ScrollView
          ref={scroller}
          style={styles.thread}
          contentContainerStyle={styles.threadContent}
          keyboardShouldPersistTaps="handled"
          // The browser's scroll bar ignores the theme; the thread does without it there.
          showsVerticalScrollIndicator={Platform.OS !== 'web'}
          onContentSizeChange={(_, height) => resized(height)}
          onLayout={follow}
          scrollEventThrottle={100}
          onScroll={(event) => {
            last.current.offset = event.nativeEvent.contentOffset.y;
            // A phone also reports scrolling it did itself while laying out;
            // there, only where the person's own scrolling stops is trusted.
            if (Platform.OS === 'web') settle(event);
          }}
          onScrollBeginDrag={() => {
            atEnd.current = false;
          }}
          onScrollEndDrag={settle}
          onMomentumScrollEnd={settle}>
          <View style={styles.earlier}>
            {messages.hasNextPage ? (
              <Button
                label={messages.isFetchingNextPage ? 'Loading...' : 'Earlier messages'}
                tone="plain"
                disabled={messages.isFetchingNextPage}
                onPress={() => messages.fetchNextPage()}
              />
            ) : null}
          </View>

          {messages.isLoadingError ? (
            <AppText variant="body" soft center>
              {messageOf(messages.error, 'Could not load the chat. Check your connection.')}
            </AppText>
          ) : messages.isPending ? null : rows.length === 0 ? (
            <View style={styles.empty}>
              <AppText variant="heading" center>
                No messages yet
              </AppText>
              <AppText variant="body" soft center>
                Say hello, share a win or ask who is up for today.
              </AppText>
            </View>
          ) : (
            rows.map((row) =>
              row.type === 'day' ? (
                <AppText key={row.key} variant="label" soft center style={styles.day}>
                  {row.label}
                </AppText>
              ) : (
                <Bubble
                  key={row.key}
                  row={row}
                  sender={profiles.get(row.message.sender_id)}
                  tone={tone}
                  open={selected === row.message.id}
                  removable={row.mine || circle.owner_id === userId}
                  onPress={() =>
                    setSelected((current) => (current === row.message.id ? null : row.message.id))
                  }
                  onRemove={() => {
                    remove.reset();
                    setRemoving(row.message);
                  }}
                />
              ),
            )
          )}
        </ScrollView>

        {send.isError ? (
          <AppText variant="small" tone="danger" accessibilityRole="alert">
            {messageOf(send.error, 'That did not send. Check your connection and try again.')}
          </AppText>
        ) : null}

        <View style={[styles.compose, { paddingBottom: space.md }]}>
          <TextInput
            accessibilityLabel={`Message ${circle.name}`}
            value={draft}
            onChangeText={setDraft}
            placeholder={`Message ${circle.name}`}
            placeholderTextColor={theme.textSoft}
            maxLength={MAX_LENGTH}
            multiline
            rows={1}
            onContentSizeChange={({ nativeEvent }) =>
              setInputHeight(
                Math.min(
                  INPUT_MAX,
                  Math.max(INPUT_MIN, Math.ceil(nativeEvent.contentSize.height) + 2 * border.width),
                ),
              )
            }
            // On the web Enter sends and Shift+Enter starts a new line.
            onKeyPress={(event) => {
              const key = event.nativeEvent as { key: string; shiftKey?: boolean };
              if (Platform.OS === 'web' && key.key === 'Enter' && !key.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
            style={[
              styles.input,
              { color: theme.text, backgroundColor: theme.surface, borderColor: theme.outline },
              Platform.OS === 'web'
                ? {
                    height: draft ? inputHeight : INPUT_MIN,
                    // No scroll bar until the field has stopped growing.
                    overflow: draft && inputHeight >= INPUT_MAX ? undefined : 'hidden',
                  }
                : null,
            ]}
          />
          <IconButton
            label="Send message"
            icon={<Send size={18} color={theme.text} strokeWidth={2.5} />}
            disabled={!draft.trim() || send.isPending}
            onPress={submit}
          />
        </View>
      </View>

      <Dialog
        visible={removing !== null}
        title="Remove this message?"
        body={
          removing?.sender_id === userId
            ? 'It will be removed for everyone in the circle.'
            : `${profiles.get(removing?.sender_id ?? '')?.display_name ?? 'Someone'} wrote it. It will be removed for everyone in the circle.`
        }
        confirmLabel={remove.isPending ? 'Removing...' : 'Remove'}
        tone="coral"
        busy={remove.isPending}
        error={
          remove.isError ? messageOf(remove.error, 'Could not remove the message. Try again.') : null
        }
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (!removing) return;
          remove.mutate(removing.id, {
            onSuccess: () => {
              setRemoving(null);
              setSelected(null);
            },
          });
        }}
      />
    </KeyboardAvoidingView>
  );
}

type BubbleProps = {
  row: Extract<ThreadRow<Message>, { type: 'message' }>;
  /** Missing once the sender has left the circle. */
  sender: CircleWithMembers['members'][number]['profile'] | undefined;
  tone: AccentName;
  /** Tapped: its actions are showing. */
  open: boolean;
  removable: boolean;
  onPress: () => void;
  onRemove: () => void;
};

function Bubble({ row, sender, tone, open, removable, onPress, onRemove }: BubbleProps) {
  const theme = useTheme();
  const { message, mine } = row;
  const name = mine ? 'You' : (sender?.display_name ?? 'Someone who left');

  return (
    <View style={[styles.line, mine ? styles.lineMine : null, row.opens ? styles.lineOpens : null]}>
      {mine ? null : (
        <View style={styles.face}>
          {row.opens && sender ? (
            <Character
              kind={sender.character_kind as CharacterKind}
              color={sender.character_color as AccentName}
              size={32}
              animated={false}
              label={sender.character_name}
            />
          ) : null}
        </View>
      )}
      <View style={[styles.words, mine ? styles.wordsMine : null]}>
        {row.opens && !mine ? (
          <AppText variant="label" soft numberOfLines={1}>
            {name}
          </AppText>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${row.time}: ${message.body}`}
          accessibilityHint={removable ? 'Shows the option to remove it' : undefined}
          accessibilityState={{ expanded: open }}
          onPress={onPress}
          style={[
            styles.bubble,
            {
              backgroundColor: mine ? accents[tone].face : theme.surface,
              borderColor: theme.outline,
            },
          ]}>
          <AppText variant="body" color={mine ? theme.onAccent : theme.text} selectable>
            {message.body}
          </AppText>
        </Pressable>
        {row.closes || open ? (
          <View style={styles.under}>
            <AppText variant="small" soft>
              {row.time}
            </AppText>
            {open && removable ? (
              <Pressable accessibilityRole="button" hitSlop={8} onPress={onRemove}>
                <AppText variant="label" tone="danger">
                  Remove
                </AppText>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: layout.contentMaxWidth + 2 * space.xxl,
    gap: space.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  headerText: {
    flex: 1,
  },
  thread: {
    flex: 1,
  },
  threadContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    gap: space.xs,
    paddingVertical: space.sm,
  },
  earlier: {
    alignSelf: 'center',
  },
  empty: {
    gap: space.sm,
    paddingVertical: space.xxl,
  },
  day: {
    paddingTop: space.md,
    paddingBottom: space.xs,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
  },
  lineMine: {
    justifyContent: 'flex-end',
  },
  lineOpens: {
    marginTop: space.sm,
  },
  face: {
    width: 32,
  },
  words: {
    maxWidth: '80%',
    alignItems: 'flex-start',
    gap: 2,
  },
  wordsMine: {
    alignItems: 'flex-end',
  },
  bubble: {
    paddingVertical: space.sm,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  under: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  compose: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: space.sm,
  },
  input: {
    flex: 1,
    minHeight: INPUT_MIN,
    maxHeight: INPUT_MAX,
    paddingHorizontal: space.md,
    paddingVertical: 10,
    fontFamily: fonts.body,
    fontSize: 16,
    borderRadius: radius.lg,
    borderWidth: border.width,
  },
});
