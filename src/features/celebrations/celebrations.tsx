import * as Haptics from 'expo-haptics';
import { useEffect, useEffectEvent, useState } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Character } from '@/characters/character';
import type { CharacterKind } from '@/characters/types';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Confetti } from '@/components/ui/confetti';
import { useUserId } from '@/features/auth/session';
import { useMyProfile, type Profile } from '@/features/profile/api';
import { useLatestXp } from '@/features/xp/api';
import { accents, border, layout, palette, radius, space, type AccentName } from '@/theme/tokens';
import { useIsWide } from '@/theme/use-theme';

import {
  finishedTheDay,
  freshEntries,
  gainFrom,
  levelUp,
  momentsFrom,
  newestAt,
  type Moment,
  type XpGain,
} from './moments';

/** How long an XP toast stays up, in milliseconds. */
const TOAST_TIME = 2600;

/**
 * Celebrates what the signed-in person earns, wherever in the app they are:
 * a toast for XP as it arrives, confetti for a finished day, and a dialog for
 * a streak milestone, an achieved goal or a new level.
 *
 * It works from the XP ledger rather than from the screens that cause it, so
 * a check-in made from any screen, or XP earned because a friend answered a
 * nudge, is celebrated the same way. Only what arrives while the app is open
 * counts: nothing is replayed on the next launch.
 */
export function Celebrations() {
  const userId = useUserId();
  const { data: profile } = useMyProfile(userId);
  const { data: latest } = useLatestXp(userId);

  // When the newest ledger entry already accounted for was written; null
  // until the ledger has been read once.
  const [since, setSince] = useState<string | null>(null);
  // The most XP held while the app has been open, so XP that is lost and
  // earned again does not celebrate the same level twice.
  const [peakXp, setPeakXp] = useState<number | null>(null);
  const [toast, setToast] = useState<(XpGain & { token: number }) | null>(null);
  const [moments, setMoments] = useState<Moment[]>([]);
  const [burst, setBurst] = useState(0);

  // State is brought up to date while rendering, not in an effect, so the
  // celebration appears in the same pass as the data that caused it.
  if (latest) {
    if (since === null) {
      setSince(newestAt(latest));
    } else {
      const fresh = freshEntries(latest, since);
      if (fresh.length > 0) {
        setSince(newestAt(fresh));
        const gain = gainFrom(fresh);
        if (gain) setToast((shown) => ({ ...gain, token: (shown?.token ?? 0) + 1 }));
        if (finishedTheDay(fresh)) setBurst((count) => count + 1);
        const earned = momentsFrom(fresh);
        if (earned.length > 0) setMoments((list) => withNew(list, earned));
      }
    }
  }

  const xp = profile?.xp;
  if (profile && xp !== undefined && (peakXp === null || xp > peakXp)) {
    setPeakXp(xp);
    const reached = peakXp === null ? null : levelUp(peakXp, xp, profile.character_name);
    if (reached) setMoments((list) => withNew(list, [reached]));
  }

  const moment = moments[0];
  // On a wide window the pages sit beside a sidebar, not under it.
  const inset = useIsWide() ? layout.sidebarWidth : 0;

  return (
    <>
      <Confetti burst={burst} inset={inset} />
      {toast ? (
        <XpToast key={toast.token} gain={toast} inset={inset} onDone={() => setToast(null)} />
      ) : null}
      {moment && profile ? (
        <MomentDialog
          key={moment.key}
          moment={moment}
          profile={profile}
          onClose={() => setMoments((list) => list.slice(1))}
        />
      ) : null}
    </>
  );
}

/** The queue with the moments it does not hold yet added at the end. */
function withNew(queue: Moment[], moments: Moment[]): Moment[] {
  const added = moments.filter((moment) => !queue.some((other) => other.key === moment.key));
  return added.length > 0 ? [...queue, ...added] : queue;
}

/** A pill that drops in under the status bar, says what was earned and leaves. */
function XpToast({
  gain,
  inset,
  onDone,
}: {
  gain: XpGain;
  /** Space to leave clear at the left. */
  inset: number;
  onDone: () => void;
}) {
  const insets = useSafeAreaInsets();
  // 0 is out of sight, 1 is in place.
  const shown = useSharedValue(0);
  const leave = useEffectEvent(onDone);

  useEffect(() => {
    shown.set(
      withSequence(
        withSpring(1, { damping: 14, stiffness: 220 }),
        withDelay(TOAST_TIME - 700, withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) })),
      ),
    );
    // The toast is mounted afresh for each gain, so this runs once per toast.
    const timer = setTimeout(() => leave(), TOAST_TIME);
    return () => clearTimeout(timer);
  }, [shown]);

  const style = useAnimatedStyle(() => {
    const s = shown.get();
    return {
      opacity: Math.min(1, s * 1.5),
      transform: [{ translateY: (s - 1) * 28 }, { scale: 0.85 + 0.15 * s }],
    };
  });

  return (
    <View
      pointerEvents="none"
      style={[styles.toastLayer, { top: insets.top + space.md, left: inset }]}>
      <Animated.View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`Plus ${gain.amount} XP. ${gain.reasons.join(', ')}`}
        style={[styles.toast, style]}>
        <AppText variant="heading" color={palette.ink}>
          +{gain.amount} XP
        </AppText>
        {gain.reasons.length > 0 ? (
          <AppText variant="small" color={palette.ink} center numberOfLines={2}>
            {gain.reasons.join(' · ')}
          </AppText>
        ) : null}
      </Animated.View>
    </View>
  );
}

/** The person's buddy celebrating under a shower of confetti. */
function MomentDialog({
  moment,
  profile,
  onClose,
}: {
  moment: Moment;
  profile: Profile;
  onClose: () => void;
}) {
  useEffect(() => {
    if (Platform.OS === 'web') return;
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, []);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.holder}>
          <Card accessibilityRole="alert">
            <View style={styles.moment}>
              <Character
                kind={profile.character_kind as CharacterKind}
                color={profile.character_color as AccentName}
                mood="celebrating"
                size={160}
                label={profile.character_name}
              />
              <View style={styles.words}>
                <AppText variant="label" center color={accents.sun.edge}>
                  {moment.eyebrow.toUpperCase()}
                </AppText>
                <AppText variant="title" center accessibilityRole="header">
                  {moment.title}
                </AppText>
                <AppText variant="body" soft center>
                  {moment.body}
                </AppText>
              </View>
              <Button label="Keep growing" tone="sun" size="lg" block onPress={onClose} />
            </View>
          </Card>
        </View>
        <Confetti burst={1} />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  toastLayer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  toast: {
    alignItems: 'center',
    maxWidth: 360,
    paddingVertical: space.sm,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    borderWidth: border.width,
    borderColor: palette.ink,
    backgroundColor: accents.sun.face,
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
    backgroundColor: 'rgba(20, 18, 43, 0.72)',
  },
  holder: {
    width: '100%',
    maxWidth: 400,
  },
  moment: {
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.sm,
  },
  words: {
    gap: space.xs,
  },
});
