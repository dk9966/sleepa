import { StyleSheet, Text, View } from "react-native";
import { formatClock, formatHours, formatHoursValue, formatSleepRange } from "@/lib/format";
import { addDays, calendarDay } from "@/lib/nights";
import { colors, fonts } from "@/lib/theme";
import type { SleepNightRow, SleepSummary } from "@/lib/types";
import { Card } from "./Card";

const BAR_MAX = 72;
const SCALE_SECONDS = 8 * 3600;

export function WeeklySleep({
  nights,
  lastNight,
  timeZone,
}: {
  nights: SleepNightRow[];
  lastNight: SleepSummary["lastNight"];
  timeZone: string;
}) {
  const columns = weekColumns(nights, lastNight?.day ?? null, timeZone);

  return (
    <Card>
      <View style={styles.weeklySleep__head}>
        <Text style={styles.weeklySleep__kicker}>{lastNight ? "Last night" : "This week"}</Text>
        {lastNight ? (
          <>
            <View style={styles.weeklySleep__duration}>
              <Text style={styles.weeklySleep__value}>{formatHoursValue(lastNight.totalSleepSeconds)}</Text>
              <Text style={styles.weeklySleep__unit}> hours</Text>
            </View>
            <Text style={styles.weeklySleep__range}>
              {formatSleepRange(lastNight.bedtimeStart, lastNight.bedtimeEnd)}
            </Text>
          </>
        ) : (
          <Text style={styles.weeklySleep__empty}>No sleep yet</Text>
        )}
      </View>

      <View style={styles.weeklySleep__week}>
        {columns.map((column) => (
          <View key={column.day} style={styles.weeklySleep__col}>
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              numberOfLines={1}
              style={[styles.weeklySleep__hours, column.selected && styles.weeklySleep__hoursSelected]}
            >
              {column.durationLabel}
            </Text>
            <View style={styles.weeklySleep__track}>
              <View
                style={[
                  styles.weeklySleep__bar,
                  { height: column.height },
                  column.selected && styles.weeklySleep__barSelected,
                ]}
              />
            </View>
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              numberOfLines={1}
              style={[styles.weeklySleep__time, column.selected && styles.weeklySleep__timeSelected]}
            >
              {column.startLabel}
            </Text>
            <Text
              adjustsFontSizeToFit
              minimumFontScale={0.7}
              numberOfLines={1}
              style={[styles.weeklySleep__time, column.selected && styles.weeklySleep__timeSelected]}
            >
              {column.endLabel}
            </Text>
            <Text style={[styles.weeklySleep__dow, column.selected && styles.weeklySleep__dowSelected]}>
              {column.letter}
            </Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

function weekColumns(nights: SleepNightRow[], lastDay: string | null, timeZone: string) {
  const byDay = new Map(nights.map((night) => [night.day, night]));
  const today = calendarDay(new Date(), timeZone);
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const longest = Math.max(
    SCALE_SECONDS,
    ...days.map((day) => byDay.get(day)?.totalSleepSeconds ?? 0)
  );

  return days.map((day) => {
    const night = byDay.get(day);
    const seconds = night?.totalSleepSeconds ?? 0;
    return {
      day,
      letter: weekdayLetter(day),
      selected: lastDay ? day === lastDay : false,
      durationLabel: seconds > 0 ? formatHours(seconds) : "",
      startLabel: night ? formatClock(night.bedtimeStart) : "",
      endLabel: night ? formatClock(night.bedtimeEnd) : "",
      height: seconds > 0 ? Math.max(8, Math.round((seconds / longest) * BAR_MAX)) : 4,
    };
  });
}

function weekdayLetter(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  if (!year || !month || !date) {
    return "";
  }
  return new Date(year, month - 1, date).toLocaleDateString("en-US", { weekday: "narrow" });
}

const styles = StyleSheet.create({
  weeklySleep__head: {
    gap: 4,
    marginBottom: 18,
  },
  weeklySleep__kicker: {
    color: colors.accent,
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 1.4,
    textTransform: "uppercase",
  },
  weeklySleep__duration: {
    alignItems: "baseline",
    flexDirection: "row",
  },
  weeklySleep__value: {
    color: colors.text,
    fontFamily: fonts.serif,
    fontSize: 36,
    letterSpacing: -0.6,
    lineHeight: 42,
  },
  weeklySleep__unit: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 16,
  },
  weeklySleep__range: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    marginTop: 2,
  },
  weeklySleep__empty: {
    color: colors.muted,
    fontFamily: fonts.serif,
    fontSize: 22,
    paddingTop: 4,
  },
  weeklySleep__week: {
    flexDirection: "row",
    gap: 4,
  },
  weeklySleep__col: {
    alignItems: "center",
    flex: 1,
    minWidth: 0,
  },
  weeklySleep__hours: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 10,
    height: 14,
    marginBottom: 6,
    textAlign: "center",
    width: "100%",
  },
  weeklySleep__hoursSelected: {
    color: colors.text,
  },
  weeklySleep__track: {
    height: BAR_MAX,
    justifyContent: "flex-end",
    width: "70%",
  },
  weeklySleep__bar: {
    backgroundColor: colors.accentDim,
    borderRadius: 6,
    minHeight: 4,
    opacity: 0.55,
    width: "100%",
  },
  weeklySleep__barSelected: {
    backgroundColor: colors.accent,
    opacity: 1,
  },
  weeklySleep__time: {
    color: colors.muted,
    fontFamily: fonts.sans,
    fontSize: 9,
    letterSpacing: -0.2,
    marginTop: 3,
    textAlign: "center",
    width: "100%",
  },
  weeklySleep__timeSelected: {
    color: colors.text,
  },
  weeklySleep__dow: {
    color: colors.muted,
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    marginTop: 8,
  },
  weeklySleep__dowSelected: {
    color: colors.text,
  },
});
