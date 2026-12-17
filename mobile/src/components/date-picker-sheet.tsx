import React, { useMemo, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import { formatFriendlyDate } from "@/utils/formatters";

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

interface DatePickerFieldProps {
  value: Date;
  onChange: (date: Date) => void;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function buildDateWithCurrentTime(year: number, month: number, day: number): Date {
  const now = new Date();
  return new Date(year, month, day, now.getHours(), now.getMinutes(), now.getSeconds());
}

export function DatePickerField({ value, onChange }: DatePickerFieldProps) {
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(value.getFullYear());
  const [viewMonth, setViewMonth] = useState(value.getMonth());

  const openSheet = () => {
    setViewYear(value.getFullYear());
    setViewMonth(value.getMonth());
    setOpen(true);
  };

  const selectDate = (next: Date) => {
    onChange(next);
    setOpen(false);
  };

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];

    for (let i = 0; i < firstDayOfWeek; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const twoDaysAgo = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 2);

  const presets = [
    { label: "Today", date: buildDateWithCurrentTime(today.getFullYear(), today.getMonth(), today.getDate()) },
    { label: "Yesterday", date: buildDateWithCurrentTime(yesterday.getFullYear(), yesterday.getMonth(), yesterday.getDate()) },
    { label: "2 days ago", date: buildDateWithCurrentTime(twoDaysAgo.getFullYear(), twoDaysAgo.getMonth(), twoDaysAgo.getDate()) },
  ];

  return (
    <>
      <Pressable
        style={({ pressed }) => ({
          backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
          borderWidth: 1,
          borderColor: semantic.border,
          borderRadius: Radius.pill,
          paddingHorizontal: 12,
          paddingVertical: 6,
          flexDirection: "row",
          alignItems: "center",
          gap: 5,
        })}
        onPress={openSheet}
      >
        <Text style={{ fontSize: 12 }}>📅</Text>
        <Text style={{ color: semantic.label, fontSize: 12, fontWeight: "600" }}>
          {formatFriendlyDate(value)}
        </Text>
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0, 0, 0, 0.65)",
            justifyContent: "flex-end",
            alignItems: "center",
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: FormMaxWidth + 40,
              backgroundColor: semantic.modalSurface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderTopLeftRadius: Radius.xl,
              borderTopRightRadius: Radius.xl,
              borderCurve: "continuous",
              padding: Spacing.three + 4,
              paddingBottom: insets.bottom + Spacing.four,
              gap: Spacing.three,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Text style={{ color: semantic.label, fontSize: 18, fontWeight: "700" }}>
                Select Date
              </Text>
              <Pressable onPress={() => setOpen(false)}>
                <Text style={{ color: semantic.secondaryLabel, fontSize: 15, fontWeight: "600" }}>
                  Close
                </Text>
              </Pressable>
            </View>

            <View style={{ flexDirection: "row", gap: Spacing.two }}>
              {presets.map((p) => {
                const active = isSameDay(value, p.date);
                return (
                  <Pressable
                    key={p.label}
                    style={{
                      flex: 1,
                      backgroundColor: active ? brand.accentTint : semantic.surface,
                      borderWidth: 1,
                      borderColor: active ? brand.accent : semantic.border,
                      borderRadius: Radius.pill,
                      paddingVertical: 8,
                      alignItems: "center",
                    }}
                    onPress={() => selectDate(p.date)}
                  >
                    <Text
                      style={{
                        color: active ? brand.accent : semantic.secondaryLabel,
                        fontSize: 12,
                        fontWeight: "700",
                      }}
                    >
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <Pressable
                style={{
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.sm,
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                }}
                onPress={() => shiftMonth(-1)}
              >
                <Text style={{ color: semantic.label, fontSize: 16, fontWeight: "700" }}>‹</Text>
              </Pressable>
              <Text style={{ color: semantic.label, fontSize: 15, fontWeight: "700" }}>
                {monthLabel}
              </Text>
              <Pressable
                style={{
                  backgroundColor: semantic.surface,
                  borderWidth: 1,
                  borderColor: semantic.border,
                  borderRadius: Radius.sm,
                  paddingHorizontal: 14,
                  paddingVertical: 6,
                }}
                onPress={() => shiftMonth(1)}
              >
                <Text style={{ color: semantic.label, fontSize: 16, fontWeight: "700" }}>›</Text>
              </Pressable>
            </View>

            <View style={{ gap: 6 }}>
              <View style={{ flexDirection: "row" }}>
                {WEEKDAYS.map((w) => (
                  <Text
                    key={w}
                    style={{
                      flex: 1,
                      textAlign: "center",
                      color: semantic.secondaryLabel,
                      fontSize: 12,
                      fontWeight: "600",
                    }}
                  >
                    {w}
                  </Text>
                ))}
              </View>

              {Array.from({ length: calendarCells.length / 7 }).map((_, rowIdx) => (
                <View key={rowIdx} style={{ flexDirection: "row" }}>
                  {calendarCells.slice(rowIdx * 7, rowIdx * 7 + 7).map((day, colIdx) => {
                    if (day === null) {
                      return <View key={colIdx} style={{ flex: 1, height: 38 }} />;
                    }
                    const cellDate = buildDateWithCurrentTime(viewYear, viewMonth, day);
                    const selected = isSameDay(value, cellDate);
                    const isToday = isSameDay(today, cellDate);
                    return (
                      <Pressable
                        key={colIdx}
                        style={{
                          flex: 1,
                          height: 38,
                          borderRadius: Radius.pill,
                          alignItems: "center",
                          justifyContent: "center",
                          backgroundColor: selected ? brand.accent : "transparent",
                          borderWidth: !selected && isToday ? 1 : 0,
                          borderColor: brand.accent,
                        }}
                        onPress={() => selectDate(cellDate)}
                      >
                        <Text
                          style={{
                            color: selected ? brand.onAccent : semantic.label,
                            fontSize: 14,
                            fontWeight: selected || isToday ? "700" : "500",
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {day}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}
