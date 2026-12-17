import { formatCompactINR } from "@shared/sip";
import React, { useMemo, useRef, useState } from "react";
import {
  GestureResponderEvent,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { Radius, Spacing, useAppTheme } from "@/constants/theme";

export type MetricTone = "neutral" | "income" | "expense" | "accent" | "amber";

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

export function useTonePalette(tone: MetricTone) {
  const { semantic, brand, scheme } = useAppTheme();

  if (tone === "income") {
    return { bg: brand.incomeTint, border: brand.income, text: brand.income };
  }
  if (tone === "expense") {
    return { bg: brand.expenseTint, border: brand.expense, text: brand.expense };
  }
  if (tone === "accent") {
    return { bg: brand.accentTint, border: brand.accent, text: brand.accent };
  }
  if (tone === "amber") {
    const amber = scheme === "dark" ? "#fbbf24" : "#d97706";
    return {
      bg: scheme === "dark" ? "rgba(245, 158, 11, 0.12)" : "rgba(217, 119, 6, 0.10)",
      border: scheme === "dark" ? "rgba(245, 158, 11, 0.28)" : "rgba(217, 119, 6, 0.26)",
      text: amber,
    };
  }
  return { bg: semantic.surfaceElevated, border: semantic.border, text: semantic.label };
}

export interface SliderFieldProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  prefix?: string;
  suffix?: string;
  hint?: string;
  headerAction?: React.ReactNode;
  allowDecimal?: boolean;
  onChange: (val: number) => void;
}

export function SliderField({
  label,
  value,
  min,
  max,
  step,
  prefix,
  suffix,
  hint,
  headerAction,
  allowDecimal = false,
  onChange,
}: SliderFieldProps) {
  const { semantic, brand } = useAppTheme();
  const [editing, setEditing] = useState<{ text: string; suffix: string | undefined } | null>(null);

  const trackRef = useRef<React.ComponentRef<typeof View>>(null);
  const trackMetricsRef = useRef({ pageX: 0, width: 1 });

  const isFocused = editing !== null && editing.suffix === suffix;
  const displayedText = isFocused ? editing.text : String(value);
  const ratio = max > min ? clamp((value - min) / (max - min), 0, 1) : 0;

  const updateFromPageX = (pageX: number) => {
    const { pageX: startX, width } = trackMetricsRef.current;
    if (width <= 0) return;
    const pct = clamp((pageX - startX) / width, 0, 1);
    const raw = min + pct * (max - min);
    const stepped = Math.round(raw / step) * step;
    const decimals = step < 0.5 ? 2 : step < 1 ? 1 : 0;
    const next = Number(clamp(stepped, min, max).toFixed(decimals));
    setEditing(null);
    onChange(next);
  };

  const handleTrackGrant = (evt: GestureResponderEvent) => {
    const pageX = evt.nativeEvent.pageX;
    trackRef.current?.measureInWindow((wx: number, _wy: number, ww: number) => {
      if (ww > 0) {
        trackMetricsRef.current = { pageX: wx, width: ww };
        updateFromPageX(pageX);
      }
    });
  };

  const handleTrackMove = (evt: GestureResponderEvent) => {
    updateFromPageX(evt.nativeEvent.pageX);
  };

  const handleTextChange = (raw: string) => {
    setEditing({ text: raw, suffix });
    const parsed = Number(raw);
    if (raw.trim() !== "" && Number.isFinite(parsed) && parsed >= 0) {
      onChange(parsed);
    }
  };

  return (
    <View style={{ gap: 5 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
        }}
      >
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <Text
            style={{
              color: semantic.secondaryLabel,
              fontSize: 11,
              fontWeight: "700",
              textTransform: "uppercase",
              letterSpacing: 0.5,
            }}
          >
            {label}
          </Text>
          {headerAction}
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            backgroundColor: semantic.surfaceElevated,
            borderWidth: 1,
            borderColor: isFocused ? brand.accent : semantic.border,
            borderRadius: Radius.sm + 2,
            paddingHorizontal: 10,
            paddingVertical: 5,
            gap: 4,
          }}
        >
          {prefix ? (
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
              {prefix}
            </Text>
          ) : null}
          <TextInput
            style={{
              minWidth: 54,
              maxWidth: 104,
              color: semantic.label,
              fontSize: 14,
              fontWeight: "700",
              textAlign: "right",
              padding: 0,
              fontVariant: ["tabular-nums"],
            }}
            keyboardType={allowDecimal ? "decimal-pad" : "numeric"}
            value={displayedText}
            onFocus={() => setEditing({ text: String(value), suffix })}
            onBlur={() => setEditing(null)}
            onChangeText={handleTextChange}
          />
          {suffix ? (
            <Text style={{ color: semantic.secondaryLabel, fontSize: 11, fontWeight: "600" }}>
              {suffix}
            </Text>
          ) : null}
        </View>
      </View>

      <View
        ref={trackRef}
        onLayout={(e) => {
          trackMetricsRef.current.width = Math.max(1, e.nativeEvent.layout.width);
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={handleTrackGrant}
        onResponderMove={handleTrackMove}
        style={{ height: 26, justifyContent: "center" }}
      >
        <View
          style={{
            height: 6,
            borderRadius: Radius.pill,
            backgroundColor: semantic.surfaceElevated,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              width: `${ratio * 100}%`,
              height: "100%",
              backgroundColor: brand.accent,
            }}
          />
        </View>
        <View
          style={{
            position: "absolute",
            left: `${ratio * 100}%`,
            marginLeft: -9,
            width: 18,
            height: 18,
            borderRadius: 9,
            backgroundColor: brand.accent,
            borderWidth: 2,
            borderColor: semantic.label,
          }}
        />
      </View>

      {hint ? (
        <Text style={{ color: semantic.secondaryLabel, fontSize: 11, opacity: 0.85 }}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function HighlightBanner({
  eyebrow,
  subtitle,
  value,
  unitSuffix,
  tone = "accent",
}: {
  eyebrow: string;
  subtitle: string;
  value: string;
  unitSuffix?: string;
  tone?: MetricTone;
}) {
  const { semantic } = useAppTheme();
  const palette = useTonePalette(tone);

  return (
    <View
      style={{
        backgroundColor: palette.bg,
        borderWidth: 1,
        borderColor: palette.border,
        borderRadius: Radius.md,
        padding: Spacing.two + 4,
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        gap: Spacing.two,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text
          style={{
            color: palette.text,
            fontSize: 10,
            fontWeight: "800",
            letterSpacing: 0.9,
            textTransform: "uppercase",
          }}
        >
          {eyebrow}
        </Text>
        <Text style={{ color: semantic.secondaryLabel, fontSize: 11, marginTop: 2 }}>
          {subtitle}
        </Text>
      </View>
      <Text
        selectable
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          color: tone === "accent" ? semantic.label : palette.text,
          fontSize: 19,
          fontWeight: "800",
          fontVariant: ["tabular-nums"],
          maxWidth: "48%",
          textAlign: "right",
        }}
      >
        {value}
        {unitSuffix ? (
          <Text style={{ color: semantic.secondaryLabel, fontSize: 11, fontWeight: "500" }}>
            {unitSuffix}
          </Text>
        ) : null}
      </Text>
    </View>
  );
}

export interface StatTileItem {
  label: string;
  value: string;
  strikeValue?: string;
  tone: MetricTone;
}

function StatTile({ item }: { item: StatTileItem }) {
  const { semantic } = useAppTheme();
  const palette = useTonePalette(item.tone);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: palette.bg,
        borderWidth: 1,
        borderColor: palette.border,
        borderRadius: Radius.md,
        padding: Spacing.two + 2,
        gap: 3,
      }}
    >
      <Text
        numberOfLines={1}
        style={{
          color: item.tone === "neutral" ? semantic.secondaryLabel : palette.text,
          fontSize: 9,
          fontWeight: "700",
          textTransform: "uppercase",
          letterSpacing: 0.4,
        }}
      >
        {item.label}
      </Text>
      <Text
        selectable
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{
          color: item.tone === "neutral" ? semantic.label : palette.text,
          fontSize: 14,
          fontWeight: "800",
          fontVariant: ["tabular-nums"],
        }}
      >
        {item.value}
      </Text>
      {item.strikeValue ? (
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            color: semantic.secondaryLabel,
            fontSize: 10,
            textDecorationLine: "line-through",
            fontVariant: ["tabular-nums"],
          }}
        >
          {item.strikeValue}
        </Text>
      ) : null}
    </View>
  );
}

export function StatTileRow({ items }: { items: StatTileItem[] }) {
  return (
    <View style={{ flexDirection: "row", gap: Spacing.two }}>
      {items.map((item) => (
        <StatTile key={item.label} item={item} />
      ))}
    </View>
  );
}

export function ProgressBreakdownBar({
  leftPct,
  leftLabel,
  rightLabel,
  leftColor,
  rightColor,
}: {
  leftPct: number;
  leftLabel: string;
  rightLabel: string;
  leftColor: string;
  rightColor: string;
}) {
  const { semantic } = useAppTheme();
  const safeLeft = clamp(leftPct, 0, 100);

  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          height: 8,
          borderRadius: Radius.pill,
          backgroundColor: semantic.surfaceElevated,
          flexDirection: "row",
          overflow: "hidden",
        }}
      >
        <View style={{ width: `${safeLeft}%`, backgroundColor: leftColor }} />
        <View style={{ width: `${100 - safeLeft}%`, backgroundColor: rightColor }} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: leftColor }} />
          <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>{leftLabel}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: rightColor }} />
          <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>{rightLabel}</Text>
        </View>
      </View>
    </View>
  );
}

export interface ChartSeriesPoint {
  label: string;
  primaryValue: number;
  secondaryValue?: number;
}

export function ComparisonBarChart({
  title,
  rightHint,
  data,
  variant,
  primaryLabel,
  secondaryLabel,
  primaryColor,
  secondaryColor,
}: {
  title: string;
  rightHint?: string;
  data: ChartSeriesPoint[];
  variant: "stacked" | "dual" | "single";
  primaryLabel: string;
  secondaryLabel?: string;
  primaryColor: string;
  secondaryColor?: string;
}) {
  const { semantic } = useAppTheme();
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);

  const sampled = useMemo(() => {
    if (data.length <= 10) return data;
    const out: ChartSeriesPoint[] = [];
    for (let i = 0; i < 10; i++) {
      const idx = Math.round((i * (data.length - 1)) / 9);
      out.push(data[idx]);
    }
    return out;
  }, [data]);

  const maxVal = useMemo(() => {
    let peak = 1;
    for (const pt of sampled) {
      peak = Math.max(peak, pt.primaryValue, pt.secondaryValue ?? 0);
    }
    return peak;
  }, [sampled]);

  const activeIdx =
    selectedIdx !== null && selectedIdx < sampled.length ? selectedIdx : sampled.length - 1;
  const inspected = sampled[activeIdx];

  return (
    <View
      style={{
        backgroundColor: semantic.surface,
        borderWidth: 1,
        borderColor: semantic.border,
        borderRadius: Radius.lg,
        padding: Spacing.three,
        gap: Spacing.two + 2,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
        }}
      >
        <Text
          style={{
            color: semantic.label,
            fontSize: 11,
            fontWeight: "800",
            letterSpacing: 0.7,
            textTransform: "uppercase",
            flex: 1,
          }}
        >
          {title}
        </Text>
        {rightHint ? (
          <Text style={{ color: semantic.secondaryLabel, fontSize: 10 }}>{rightHint}</Text>
        ) : null}
      </View>

      {inspected ? (
        <View
          style={{
            backgroundColor: semantic.surfaceElevated,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.sm + 2,
            paddingHorizontal: 10,
            paddingVertical: 7,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
          }}
        >
          <Text style={{ color: semantic.label, fontSize: 11, fontWeight: "700" }}>
            {inspected.label}
          </Text>
          {secondaryLabel && inspected.secondaryValue !== undefined ? (
            <Text style={{ color: secondaryColor ?? semantic.secondaryLabel, fontSize: 11, fontVariant: ["tabular-nums"] }}>
              {secondaryLabel} {formatCompactINR(inspected.secondaryValue)}
            </Text>
          ) : null}
          <Text style={{ color: primaryColor, fontSize: 11, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
            {primaryLabel} {formatCompactINR(inspected.primaryValue)}
          </Text>
        </View>
      ) : null}

      <View
        style={{
          height: 140,
          flexDirection: "row",
          alignItems: "flex-end",
          gap: 6,
          paddingTop: 6,
        }}
      >
        {sampled.map((pt, idx) => {
          const isSelected = idx === activeIdx;
          const primaryPct = clamp((pt.primaryValue / maxVal) * 100, 4, 100);
          const secondaryPct =
            pt.secondaryValue !== undefined ? clamp((pt.secondaryValue / maxVal) * 100, 2, 100) : 0;

          return (
            <Pressable
              key={`${pt.label}-${idx}`}
              style={{
                flex: 1,
                height: "100%",
                justifyContent: "flex-end",
                alignItems: "center",
                gap: 4,
              }}
              onPress={() => setSelectedIdx(idx)}
            >
              {variant === "stacked" ? (
                <View
                  style={{
                    width: "100%",
                    height: `${primaryPct}%`,
                    borderRadius: 6,
                    overflow: "hidden",
                    backgroundColor: primaryColor,
                    borderWidth: isSelected ? 1.5 : 0,
                    borderColor: semantic.label,
                    justifyContent: "flex-end",
                  }}
                >
                  <View
                    style={{
                      width: "100%",
                      height: `${pt.primaryValue > 0 ? clamp(((pt.secondaryValue ?? 0) / pt.primaryValue) * 100, 0, 100) : 100}%`,
                      backgroundColor: secondaryColor ?? semantic.secondaryLabel,
                    }}
                  />
                </View>
              ) : variant === "dual" ? (
                <View
                  style={{
                    width: "100%",
                    height: "100%",
                    flexDirection: "row",
                    alignItems: "flex-end",
                    justifyContent: "center",
                    gap: 2,
                    borderBottomWidth: isSelected ? 2 : 0,
                    borderBottomColor: semantic.label,
                  }}
                >
                  <View
                    style={{
                      flex: 1,
                      height: `${primaryPct}%`,
                      backgroundColor: primaryColor,
                      borderRadius: 4,
                    }}
                  />
                  <View
                    style={{
                      flex: 1,
                      height: `${secondaryPct}%`,
                      backgroundColor: secondaryColor ?? semantic.secondaryLabel,
                      borderRadius: 4,
                      opacity: 0.75,
                    }}
                  />
                </View>
              ) : (
                <View
                  style={{
                    width: "100%",
                    height: `${primaryPct}%`,
                    backgroundColor: primaryColor,
                    borderRadius: 6,
                    borderWidth: isSelected ? 1.5 : 0,
                    borderColor: semantic.label,
                  }}
                />
              )}

              <Text
                numberOfLines={1}
                style={{
                  color: isSelected ? semantic.label : semantic.secondaryLabel,
                  fontSize: 9,
                  fontWeight: isSelected ? "700" : "500",
                }}
              >
                {pt.label.replace("Yr ", "Y").replace("Mo ", "M")}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export interface TableColumn {
  key: string;
  title: string;
  flex: number;
  align?: "left" | "right";
  color?: string;
  bold?: boolean;
}

export function ExpandableScheduleCard({
  title,
  isOpen,
  onToggle,
  columns,
  rows,
}: {
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  columns: TableColumn[];
  rows: Record<string, string>[];
}) {
  const { semantic, brand } = useAppTheme();

  return (
    <View style={{ gap: Spacing.two }}>
      <Pressable
        style={{
          backgroundColor: semantic.surface,
          borderWidth: 1,
          borderColor: semantic.border,
          borderRadius: Radius.md,
          paddingHorizontal: Spacing.three,
          paddingVertical: 12,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
        onPress={onToggle}
      >
        <Text
          style={{
            color: semantic.label,
            fontSize: 11,
            fontWeight: "800",
            textTransform: "uppercase",
            letterSpacing: 0.6,
          }}
        >
          {title}
        </Text>
        <Text style={{ color: brand.accent, fontSize: 14, fontWeight: "700" }}>
          {isOpen ? "▴" : "▾"}
        </Text>
      </Pressable>

      {isOpen ? (
        <View
          style={{
            backgroundColor: semantic.surface,
            borderWidth: 1,
            borderColor: semantic.border,
            borderRadius: Radius.lg,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              paddingHorizontal: Spacing.two + 4,
              paddingVertical: 10,
              backgroundColor: semantic.surfaceElevated,
              borderBottomWidth: 1,
              borderBottomColor: semantic.border,
            }}
          >
            {columns.map((col) => (
              <Text
                key={col.key}
                numberOfLines={1}
                style={{
                  flex: col.flex,
                  color: col.color ?? semantic.secondaryLabel,
                  fontSize: 9,
                  fontWeight: "700",
                  textAlign: col.align ?? "right",
                }}
              >
                {col.title}
              </Text>
            ))}
          </View>

          {rows.map((row, idx) => (
            <View
              key={`${row[columns[0].key]}-${idx}`}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingHorizontal: Spacing.two + 4,
                paddingVertical: 9,
                borderTopWidth: idx === 0 ? 0 : 1,
                borderTopColor: semantic.border,
              }}
            >
              {columns.map((col) => (
                <Text
                  key={col.key}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{
                    flex: col.flex,
                    color: col.color ?? (col.bold ? semantic.label : semantic.secondaryLabel),
                    fontSize: 11,
                    fontWeight: col.bold ? "700" : "500",
                    textAlign: col.align ?? "right",
                    fontVariant: ["tabular-nums"],
                  }}
                >
                  {row[col.key]}
                </Text>
              ))}
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
