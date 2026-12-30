import { TabList, TabSlot, TabTrigger, Tabs, type TabTriggerSlotProps } from 'expo-router/ui';
import { Bell, CalendarCheck, Smile, Sprout, Target, Users, type LucideIcon } from 'lucide-react-native';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { accents, border, layout, radius, space, type AccentName } from '@/theme/tokens';
import { useIsWide, useTheme } from '@/theme/use-theme';

import { AppText } from './ui/app-text';

type TabDef = {
  name: string;
  href: '/' | '/circles' | '/goals' | '/inbox' | '/me';
  label: string;
  icon: LucideIcon;
  tone: AccentName;
};

const TABS: TabDef[] = [
  { name: 'today', href: '/', label: 'Today', icon: CalendarCheck, tone: 'leaf' },
  { name: 'circles', href: '/circles', label: 'Circles', icon: Users, tone: 'sky' },
  { name: 'goals', href: '/goals', label: 'Goals', icon: Target, tone: 'sun' },
  { name: 'inbox', href: '/inbox', label: 'Inbox', icon: Bell, tone: 'coral' },
  { name: 'me', href: '/me', label: 'Me', icon: Smile, tone: 'grape' },
];

/**
 * App navigation: a bottom bar on phones and a sidebar on wide windows. The
 * same routes back both layouts.
 */
export default function AppTabs() {
  const theme = useTheme();
  const wide = useIsWide();

  return (
    <Tabs
      style={[
        styles.root,
        { backgroundColor: theme.bg, flexDirection: wide ? 'row' : 'column-reverse' },
      ]}>
      <TabList asChild>
        <NavContainer wide={wide}>
          {TABS.map((tab) => (
            <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
              <NavItem tab={tab} wide={wide} />
            </TabTrigger>
          ))}
        </NavContainer>
      </TabList>
      <TabSlot style={styles.slot} />
    </Tabs>
  );
}

function NavContainer({ wide, children, style, ...rest }: ViewProps & { wide: boolean }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  if (wide) {
    return (
      <View
        {...rest}
        accessibilityRole="tablist"
        style={[
          styles.sidebar,
          {
            backgroundColor: theme.surface,
            borderRightColor: theme.outline,
            paddingTop: insets.top + space.xl,
          },
        ]}>
        <View style={styles.brand}>
          <View
            style={[
              styles.brandMark,
              { backgroundColor: accents.leaf.face, borderColor: theme.outline },
            ]}>
            <Sprout size={22} color={theme.onAccent} strokeWidth={2.5} />
          </View>
          <AppText variant="heading">Grow2gether</AppText>
        </View>
        {children}
      </View>
    );
  }

  return (
    <View
      {...rest}
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: theme.surface,
          borderTopColor: theme.outline,
          paddingBottom: insets.bottom,
          paddingLeft: insets.left + space.sm,
          paddingRight: insets.right + space.sm,
        },
      ]}>
      {children}
    </View>
  );
}

// The trigger passes a View ref; Pressable has its own ref type.
type NavItemProps = Omit<TabTriggerSlotProps, 'ref'> &
  Pick<ComponentProps<typeof Pressable>, 'ref'> & { tab: TabDef; wide: boolean };

function NavItem({ tab, wide, isFocused, style, ...rest }: NavItemProps) {
  const theme = useTheme();
  const Icon = tab.icon;
  const iconColor = isFocused ? theme.onAccent : theme.textSoft;

  if (wide) {
    return (
      <Pressable
        {...rest}
        accessibilityRole="tab"
        accessibilityState={{ selected: !!isFocused }}
        style={({ pressed }) => [
          styles.row,
          {
            backgroundColor: isFocused ? accents[tab.tone].face : 'transparent',
            borderColor: isFocused ? theme.outline : 'transparent',
          },
          pressed && styles.pressed,
        ]}>
        <Icon size={22} color={iconColor} strokeWidth={2.5} />
        <AppText variant="label" color={isFocused ? theme.onAccent : theme.textSoft}>
          {tab.label}
        </AppText>
      </Pressable>
    );
  }

  return (
    <Pressable
      {...rest}
      accessibilityRole="tab"
      accessibilityState={{ selected: !!isFocused }}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}>
      <View
        style={[
          styles.itemPill,
          {
            backgroundColor: isFocused ? accents[tab.tone].face : 'transparent',
            borderColor: isFocused ? theme.outline : 'transparent',
          },
        ]}>
        <Icon size={22} color={iconColor} strokeWidth={2.5} />
      </View>
      <AppText variant="tiny" color={isFocused ? theme.text : theme.textSoft}>
        {tab.label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  slot: {
    flex: 1,
  },
  pressed: {
    opacity: 0.7,
  },

  bar: {
    flexDirection: 'row',
    borderTopWidth: border.width,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    minHeight: layout.tabBarHeight,
    paddingVertical: space.sm,
  },
  itemPill: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 52,
    height: 32,
    borderRadius: radius.pill,
    borderWidth: border.width,
  },

  sidebar: {
    width: layout.sidebarWidth,
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
    borderRightWidth: border.width,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginBottom: space.xl,
    paddingHorizontal: space.sm,
  },
  brandMark: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: border.width,
  },
});
