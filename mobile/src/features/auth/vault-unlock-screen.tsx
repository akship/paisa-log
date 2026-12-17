import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassBackdrop } from "@/components/glass-backdrop";
import { FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import { useAuth } from "@/features/auth/auth-context";

const PIN_LENGTH = 6;
const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["", "0", "del"],
];

export function VaultUnlockScreen() {
  const {
    preferences,
    canUnlockWithBiometrics,
    unlockWithPin,
    unlockWithBiometrics,
    signOut,
  } = useAuth();
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();

  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoPromptedRef = useRef(false);

  const isFirstTimeSetup = !preferences?.encryptionSalt || !preferences?.pinVerificationToken;
  const keySize = Math.max(56, Math.min(76, Math.floor(Math.min(width * 0.19, height * 0.095))));

  useEffect(() => {
    if (isFirstTimeSetup || !canUnlockWithBiometrics || autoPromptedRef.current) return;
    autoPromptedRef.current = true;
    const timer = setTimeout(() => {
      unlockWithBiometrics()
        .then((res) => {
          if (!res.success && res.error) {
            setError(res.error);
          }
        })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [isFirstTimeSetup, canUnlockWithBiometrics, unlockWithBiometrics]);

  const handleBiometricPress = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await unlockWithBiometrics();
      if (!res.success && res.error) {
        setError(res.error);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Biometric unlock failed");
    } finally {
      setBusy(false);
    }
  };

  const submitPin = async (value: string) => {
    setBusy(true);
    setError(null);
    try {
      await unlockWithPin(value);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to unlock vault");
      setPin("");
    } finally {
      setBusy(false);
    }
  };

  const handleKeyPress = (key: string) => {
    if (busy || !key) return;
    if (key === "del") {
      setPin((prev) => prev.slice(0, -1));
      setError(null);
      return;
    }
    if (pin.length >= PIN_LENGTH) return;
    const next = pin + key;
    setPin(next);
    if (next.length === PIN_LENGTH) {
      submitPin(next);
    }
  };

  return (
    <GlassBackdrop>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "space-between",
          alignItems: "center",
          paddingTop: insets.top + Spacing.four,
          paddingBottom: insets.bottom + Spacing.four,
          paddingHorizontal: Spacing.four,
          gap: Spacing.three,
        }}
      >
        <View
          style={{
            width: "100%",
            maxWidth: FormMaxWidth,
            alignItems: "center",
            gap: Spacing.two,
            marginTop: Spacing.two,
          }}
        >
          <Text
            style={{
              color: semantic.label,
              fontSize: 22,
              fontWeight: "700",
              textAlign: "center",
            }}
          >
            {isFirstTimeSetup ? "Set Your 6-Digit Vault PIN" : "Unlock Vault"}
          </Text>
          <Text
            style={{
              color: semantic.secondaryLabel,
              fontSize: 14,
              textAlign: "center",
            }}
          >
            {isFirstTimeSetup
              ? "This PIN encrypts your entries end-to-end across web and mobile."
              : "Enter your 6-digit Paisa Log PIN to unlock your entries."}
          </Text>
        </View>

        <View style={{ flexDirection: "row", justifyContent: "center", gap: Spacing.three }}>
          {Array.from({ length: PIN_LENGTH }).map((_, i) => (
            <View
              key={i}
              style={{
                width: 14,
                height: 14,
                borderRadius: Radius.pill,
                borderWidth: 2,
                borderColor: i < pin.length ? brand.accent : semantic.border,
                backgroundColor: i < pin.length ? brand.accent : "transparent",
              }}
            />
          ))}
        </View>

        <View style={{ minHeight: 24, alignItems: "center", justifyContent: "center" }}>
          {busy ? (
            <ActivityIndicator color={brand.accent} />
          ) : error ? (
            <Text style={{ color: brand.expense, fontSize: 14, textAlign: "center" }}>
              {error}
            </Text>
          ) : null}
        </View>

        <View
          style={{
            gap: Spacing.three,
            alignItems: "center",
            width: "100%",
            maxWidth: FormMaxWidth,
          }}
        >
          {KEYPAD_ROWS.map((row, rowIdx) => (
            <View key={rowIdx} style={{ flexDirection: "row", gap: Spacing.three }}>
              {row.map((key, colIdx) => {
                if (!key) {
                  return <View key={`empty_${colIdx}`} style={{ width: keySize, height: keySize }} />;
                }
                return (
                  <Pressable
                    key={key}
                    style={({ pressed }) => ({
                      width: keySize,
                      height: keySize,
                      borderRadius: Radius.pill,
                      borderWidth: 1,
                      borderColor: semantic.border,
                      backgroundColor: pressed ? semantic.surfaceElevated : semantic.surface,
                      alignItems: "center",
                      justifyContent: "center",
                    })}
                    onPress={() => handleKeyPress(key)}
                    disabled={busy}
                  >
                    <Text
                      style={{
                        color: semantic.label,
                        fontSize: 22,
                        fontWeight: "600",
                        fontVariant: ["tabular-nums"],
                      }}
                    >
                      {key === "del" ? "⌫" : key}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </View>

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: Spacing.three,
            flexWrap: "wrap",
          }}
        >
          {!isFirstTimeSetup && canUnlockWithBiometrics ? (
            <Pressable
              style={({ pressed }) => ({
                backgroundColor: pressed ? semantic.surfaceElevated : brand.accentTint,
                borderWidth: 1,
                borderColor: brand.accent,
                borderRadius: Radius.pill,
                paddingHorizontal: 16,
                paddingVertical: 8,
              })}
              onPress={handleBiometricPress}
              disabled={busy}
            >
              <Text style={{ color: brand.accent, fontSize: 13, fontWeight: "700" }}>
                Use Biometrics
              </Text>
            </Pressable>
          ) : null}

          <Pressable
            style={{ paddingVertical: Spacing.two, paddingHorizontal: Spacing.three }}
            onPress={signOut}
            disabled={busy}
          >
            <Text style={{ color: semantic.secondaryLabel, fontSize: 14, fontWeight: "600" }}>
              Switch Account
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </GlassBackdrop>
  );
}
