import { CalcMode, CalculatorDetailItem, SavedCalculatorScenario } from "@shared/sip";
import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassBackdrop } from "@/components/glass-backdrop";
import { FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import { formatFriendlyDate } from "@/utils/formatters";

const MODE_LABELS: Record<CalcMode, string> = {
  sip: "SIP",
  lumpsum: "Lump Sum",
  goal: "Goal Planner",
  emi: "EMI & Prepay",
  swp: "SWP",
  cagr: "CAGR",
};

interface SaveNameModalProps {
  visible: boolean;
  title: string;
  submitLabel: string;
  defaultName: string;
  initialName: string;
  mode: CalcMode;
  headlineLabel: string;
  headlineValue: string;
  details: CalculatorDetailItem[];
  saving: boolean;
  onClose: () => void;
  onSubmit: (finalName: string) => void;
}

export function SaveCalculatorModal({
  visible,
  title,
  submitLabel,
  defaultName,
  initialName,
  mode,
  headlineLabel,
  headlineValue,
  details,
  saving,
  onClose,
  onSubmit,
}: SaveNameModalProps) {
  const { semantic, brand } = useAppTheme();
  const [nameInput, setNameInput] = useState(initialName);

  const handleConfirm = () => {
    Keyboard.dismiss();
    const resolved = nameInput.trim() || defaultName;
    onSubmit(resolved);
  };

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{
          flex: 1,
          backgroundColor: "rgba(0,0,0,0.65)",
        }}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            justifyContent: "center",
            padding: Spacing.three,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: FormMaxWidth,
              alignSelf: "center",
              backgroundColor: semantic.modalSurface,
              borderWidth: 1,
              borderColor: semantic.border,
              borderRadius: Radius.xl,
              padding: Spacing.three,
              gap: Spacing.two + 4,
            }}
          >
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ color: semantic.label, fontSize: 17, fontWeight: "700" }}>{title}</Text>
            <View
              style={{
                backgroundColor: brand.accentTint,
                borderWidth: 1,
                borderColor: brand.accent,
                borderRadius: Radius.pill,
                paddingHorizontal: 10,
                paddingVertical: 3,
              }}
            >
              <Text style={{ color: brand.accent, fontSize: 10, fontWeight: "700" }}>
                {MODE_LABELS[mode]}
              </Text>
            </View>
          </View>

          <View
            style={{
              backgroundColor: semantic.surfaceElevated,
              borderWidth: 1,
              borderColor: semantic.border,
              borderRadius: Radius.md,
              padding: Spacing.two + 2,
              gap: 4,
            }}
          >
            <Text style={{ color: semantic.secondaryLabel, fontSize: 11, fontWeight: "600" }}>
              {headlineLabel}
            </Text>
            <Text
              style={{
                color: brand.income,
                fontSize: 20,
                fontWeight: "800",
                fontVariant: ["tabular-nums"],
              }}
            >
              {headlineValue}
            </Text>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }} numberOfLines={2}>
              {details
                .slice(0, 3)
                .map((d) => `${d.label}: ${d.value}`)
                .join(" · ")}
            </Text>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ color: semantic.secondaryLabel, fontSize: 12, fontWeight: "600" }}>
              Name (optional)
            </Text>
            <TextInput
              style={{
                backgroundColor: semantic.surfaceElevated,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.md,
                paddingHorizontal: 12,
                paddingVertical: 10,
                color: semantic.label,
                fontSize: 14,
              }}
              placeholder={defaultName}
              placeholderTextColor={semantic.secondaryLabel}
              value={nameInput}
              onChangeText={setNameInput}
              returnKeyType="done"
              onSubmitEditing={handleConfirm}
              autoFocus
            />
          </View>

          <View style={{ flexDirection: "row", gap: Spacing.two }}>
            <Pressable
              style={{
                flex: 1,
                backgroundColor: semantic.surfaceElevated,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.md,
                paddingVertical: 12,
                alignItems: "center",
              }}
              onPress={onClose}
              disabled={saving}
            >
              <Text style={{ color: semantic.secondaryLabel, fontSize: 13, fontWeight: "700" }}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              style={{
                flex: 1,
                backgroundColor: brand.accent,
                borderRadius: Radius.md,
                paddingVertical: 12,
                alignItems: "center",
              }}
              onPress={handleConfirm}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={brand.onAccent} />
              ) : (
                <Text style={{ color: brand.onAccent, fontSize: 13, fontWeight: "700" }}>
                  {submitLabel}
                </Text>
              )}
            </Pressable>
          </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

interface SavedCalculatorsSheetProps {
  visible: boolean;
  scenarios: SavedCalculatorScenario[];
  saving: boolean;
  notice?: { id: number; text: string } | null;
  onClose: () => void;
  onLoadForEdit: (scenario: SavedCalculatorScenario) => void;
  onRename: (scenario: SavedCalculatorScenario, nextName: string) => void;
  onDelete: (scenarioId: string) => void;
}

export function SavedCalculatorsSheet({
  visible,
  scenarios,
  saving,
  notice,
  onClose,
  onLoadForEdit,
  onRename,
  onDelete,
}: SavedCalculatorsSheetProps) {
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [renamingScenario, setRenamingScenario] = useState<SavedCalculatorScenario | null>(null);

  const confirmDelete = (item: SavedCalculatorScenario) => {
    Alert.alert("Delete Saved Result", `"${item.name}" (${item.headlineValue})`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => onDelete(item.id),
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <GlassBackdrop>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            width: "100%",
            maxWidth: FormMaxWidth,
            alignSelf: "center",
            paddingTop: insets.top + Spacing.two,
            paddingBottom: insets.bottom + Spacing.four,
            paddingHorizontal: Spacing.three,
            gap: Spacing.three,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
              gap: Spacing.two,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: semantic.label, fontSize: 20, fontWeight: "700" }}>
                Saved Calculations
              </Text>
              <Text style={{ color: semantic.secondaryLabel, fontSize: 12 }}>
                Tap any card for all saved inputs &amp; results
              </Text>
            </View>
            <Pressable
              style={({ pressed }) => ({
                backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.pill,
                paddingHorizontal: 14,
                paddingVertical: 6,
              })}
              onPress={onClose}
            >
              <Text style={{ color: semantic.label, fontSize: 13, fontWeight: "600" }}>Done</Text>
            </Pressable>
          </View>

          {notice ? (
            <View
              style={{
                backgroundColor: brand.incomeTint,
                borderWidth: 1,
                borderColor: brand.income,
                borderRadius: Radius.md,
                paddingHorizontal: 12,
                paddingVertical: 8,
              }}
            >
              <Text style={{ color: brand.income, fontSize: 12, fontWeight: "600", textAlign: "center" }}>
                {notice.text}
              </Text>
            </View>
          ) : null}

          {scenarios.length === 0 ? (
            <View
              style={{
                backgroundColor: semantic.surface,
                borderWidth: 1,
                borderColor: semantic.border,
                borderRadius: Radius.lg,
                padding: Spacing.four,
                alignItems: "center",
                gap: 6,
              }}
            >
              <Text style={{ color: semantic.label, fontSize: 15, fontWeight: "700" }}>
                No saved calculations yet
              </Text>
              <Text style={{ color: semantic.secondaryLabel, fontSize: 12, textAlign: "center" }}>
                Configure any calculator and tap Save Result to store its parameters and results.
              </Text>
            </View>
          ) : (
            scenarios.map((item) => {
              const isExpanded = expandedId === item.id;
              return (
                <View
                  key={item.id}
                  style={{
                    backgroundColor: semantic.surface,
                    borderWidth: 1,
                    borderColor: semantic.border,
                    borderTopColor: semantic.borderTopSheen,
                    borderRadius: Radius.lg,
                    padding: Spacing.three,
                    gap: Spacing.two + 2,
                  }}
                >
                  <Pressable
                    style={{ gap: Spacing.two }}
                    onPress={() => setExpandedId((prev) => (prev === item.id ? null : item.id))}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: Spacing.two,
                      }}
                    >
                      <View style={{ flex: 1, gap: 3 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                          <View
                            style={{
                              backgroundColor: brand.accentTint,
                              borderWidth: 1,
                              borderColor: brand.accent,
                              borderRadius: Radius.pill,
                              paddingHorizontal: 8,
                              paddingVertical: 2,
                            }}
                          >
                            <Text style={{ color: brand.accent, fontSize: 10, fontWeight: "700" }}>
                              {MODE_LABELS[item.mode]}
                            </Text>
                          </View>
                          <Text style={{ color: semantic.secondaryLabel, fontSize: 11 }}>
                            {formatFriendlyDate(new Date(item.updatedAt))}
                          </Text>
                        </View>
                        <Text style={{ color: semantic.label, fontSize: 15, fontWeight: "700" }}>
                          {item.name}
                        </Text>
                      </View>

                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={{ color: semantic.secondaryLabel, fontSize: 10, fontWeight: "600" }}>
                          {item.headlineLabel}
                        </Text>
                        <Text
                          selectable
                          style={{
                            color: brand.income,
                            fontSize: 16,
                            fontWeight: "800",
                            fontVariant: ["tabular-nums"],
                          }}
                        >
                          {item.headlineValue}
                        </Text>
                      </View>
                    </View>

                    <Text style={{ color: brand.accent, fontSize: 11, fontWeight: "600" }}>
                      {isExpanded ? "Hide Details ▴" : `Show All Details (${item.details.length}) ▾`}
                    </Text>
                  </Pressable>

                  {isExpanded ? (
                    <View
                      style={{
                        backgroundColor: semantic.surfaceElevated,
                        borderWidth: 1,
                        borderColor: semantic.border,
                        borderRadius: Radius.md,
                        padding: Spacing.two + 2,
                        gap: 6,
                      }}
                    >
                      {item.details.map((row) => (
                        <View
                          key={`${item.id}-${row.label}`}
                          style={{
                            flexDirection: "row",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: Spacing.two,
                          }}
                        >
                          <Text style={{ color: semantic.secondaryLabel, fontSize: 12 }}>
                            {row.label}
                          </Text>
                          <Text
                            selectable
                            style={{
                              color: semantic.label,
                              fontSize: 12,
                              fontWeight: "700",
                              fontVariant: ["tabular-nums"],
                            }}
                          >
                            {row.value}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <View
                    style={{
                      flexDirection: "row",
                      gap: Spacing.two,
                      paddingTop: Spacing.one,
                      borderTopWidth: 1,
                      borderTopColor: semantic.border,
                    }}
                  >
                    <Pressable
                      style={{
                        flex: 1.3,
                        backgroundColor: brand.accentTint,
                        borderWidth: 1,
                        borderColor: brand.accent,
                        borderRadius: Radius.sm + 2,
                        paddingVertical: 8,
                        alignItems: "center",
                      }}
                      onPress={() => onLoadForEdit(item)}
                      disabled={saving}
                    >
                      <Text style={{ color: brand.accent, fontSize: 12, fontWeight: "700" }}>
                        Load &amp; Edit
                      </Text>
                    </Pressable>

                    <Pressable
                      style={{
                        flex: 1,
                        backgroundColor: semantic.surfaceElevated,
                        borderWidth: 1,
                        borderColor: semantic.border,
                        borderRadius: Radius.sm + 2,
                        paddingVertical: 8,
                        alignItems: "center",
                      }}
                      onPress={() => setRenamingScenario(item)}
                      disabled={saving}
                    >
                      <Text style={{ color: semantic.label, fontSize: 12, fontWeight: "600" }}>
                        Rename
                      </Text>
                    </Pressable>

                    <Pressable
                      style={{
                        flex: 0.9,
                        backgroundColor: brand.expenseTint,
                        borderWidth: 1,
                        borderColor: brand.expense,
                        borderRadius: Radius.sm + 2,
                        paddingVertical: 8,
                        alignItems: "center",
                      }}
                      onPress={() => confirmDelete(item)}
                      disabled={saving}
                    >
                      <Text style={{ color: brand.expense, fontSize: 12, fontWeight: "700" }}>
                        Delete
                      </Text>
                    </Pressable>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>

        {renamingScenario ? (
          <SaveCalculatorModal
            key={renamingScenario.id}
            visible
            title="Rename Saved Result"
            submitLabel="Save Name"
            defaultName={renamingScenario.name}
            initialName={renamingScenario.name}
            mode={renamingScenario.mode}
            headlineLabel={renamingScenario.headlineLabel}
            headlineValue={renamingScenario.headlineValue}
            details={renamingScenario.details}
            saving={saving}
            onClose={() => setRenamingScenario(null)}
            onSubmit={(nextName) => {
              onRename(renamingScenario, nextName);
              setRenamingScenario(null);
            }}
          />
        ) : null}
      </GlassBackdrop>
    </Modal>
  );
}
