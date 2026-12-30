import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import {
  addDays,
  formatDate,
  formatMonth,
  monthStart,
  weekStart,
  type LocalDate,
} from '@/lib/dates';
import { border, palette, radius, space, type } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Card } from './card';
import { IconButton } from './icon-button';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export type DateFieldProps = {
  label: string;
  value: LocalDate | null;
  onChange: (value: LocalDate | null) => void;
  /** Shown while no date is set. */
  placeholder: string;
  /** The earliest date that can be picked. */
  min: LocalDate;
};

/** A date chosen from a calendar, or left empty. */
export function DateField({ label, value, onChange, placeholder, min }: DateFieldProps) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  // The first day of the month on show.
  const [month, setMonth] = useState(monthStart(value ?? min));

  // Six weeks from the Monday on or before the first, which covers any month.
  const first = weekStart(month);
  const days = Array.from({ length: 42 }, (_, i) => addDays(first, i));
  const weeks = Array.from({ length: 6 }, (_, i) => days.slice(i * 7, i * 7 + 7)).filter((week) =>
    week.some((day) => monthStart(day) === month),
  );

  function show() {
    setMonth(monthStart(value ?? min));
    setOpen(true);
  }

  function pick(day: LocalDate) {
    onChange(day);
    setOpen(false);
  }

  return (
    <View style={styles.root}>
      <AppText variant="label">{label}</AppText>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value ? formatDate(value) : placeholder}. Opens a calendar`}
          onPress={show}
          style={[styles.field, { backgroundColor: theme.surface, borderColor: theme.outline }]}>
          <CalendarDays size={20} color={theme.text} strokeWidth={2.5} />
          <AppText variant="bodyBold" soft={!value} style={styles.fieldText}>
            {value ? formatDate(value) : placeholder}
          </AppText>
        </Pressable>
        {value ? (
          <IconButton
            label={`Clear ${label.toLowerCase()}`}
            icon={<X size={20} color={theme.text} strokeWidth={2.5} />}
            onPress={() => onChange(null)}
          />
        ) : null}
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)} accessible={false}>
          {/* Presses inside the card must not close the calendar. */}
          <Pressable style={styles.holder} onPress={() => {}} accessible={false}>
            <Card>
              <View style={styles.calendar}>
                <View style={styles.header}>
                  <IconButton
                    label="Previous month"
                    icon={<ChevronLeft size={22} color={theme.text} strokeWidth={2.5} />}
                    disabled={month <= monthStart(min)}
                    onPress={() => setMonth(monthStart(month, -1))}
                  />
                  <AppText variant="heading" accessibilityLiveRegion="polite">
                    {formatMonth(month)}
                  </AppText>
                  <IconButton
                    label="Next month"
                    icon={<ChevronRight size={22} color={theme.text} strokeWidth={2.5} />}
                    onPress={() => setMonth(monthStart(month, 1))}
                  />
                </View>

                <View style={styles.week} accessibilityElementsHidden importantForAccessibility="no">
                  {WEEKDAYS.map((name, index) => (
                    <View key={index} style={styles.cell}>
                      <AppText variant="small" soft center>
                        {name}
                      </AppText>
                    </View>
                  ))}
                </View>
                {weeks.map((week) => (
                  <View key={week[0]} style={styles.week}>
                    {week.map((day) => {
                      // Days of the neighbouring months are left blank.
                      if (monthStart(day) !== month) return <View key={day} style={styles.cell} />;
                      const selected = day === value;
                      const allowed = day >= min;
                      return (
                        <View key={day} style={styles.cell}>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={formatDate(day)}
                            accessibilityState={{ selected, disabled: !allowed }}
                            disabled={!allowed}
                            onPress={() => pick(day)}
                            style={[
                              styles.day,
                              {
                                backgroundColor: selected ? palette.leaf : 'transparent',
                                borderColor: selected ? theme.outline : 'transparent',
                                opacity: allowed ? 1 : 0.3,
                              },
                            ]}>
                            <AppText variant="bodyBold" color={selected ? theme.onAccent : undefined}>
                              {Number(day.slice(8))}
                            </AppText>
                          </Pressable>
                        </View>
                      );
                    })}
                  </View>
                ))}

                <Button label="Cancel" tone="plain" block onPress={() => setOpen(false)} />
              </View>
            </Card>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  field: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: border.width,
  },
  fieldText: {
    ...type.bodyBold,
    flex: 1,
  },
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.xl,
    backgroundColor: 'rgba(20, 18, 43, 0.6)',
  },
  holder: {
    width: '100%',
    maxWidth: 360,
  },
  calendar: {
    gap: space.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  week: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
  },
  day: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19,
    borderWidth: border.width,
  },
});
