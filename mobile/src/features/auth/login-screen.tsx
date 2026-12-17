import React, { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassBackdrop } from "@/components/glass-backdrop";
import { FormMaxWidth, Radius, Spacing, useAppTheme } from "@/constants/theme";
import { useAuth } from "@/features/auth/auth-context";

export function LoginScreen() {
  const { signInWithGoogle } = useAuth();
  const { semantic, brand } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sign in with Google");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GlassBackdrop>
      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: "center",
          alignItems: "center",
          paddingTop: insets.top + Spacing.four,
          paddingBottom: insets.bottom + Spacing.four,
          paddingHorizontal: Spacing.four,
        }}
      >
      <View style={{ width: "100%", maxWidth: FormMaxWidth, gap: Spacing.three }}>
        <View
          style={{
            alignSelf: "flex-start",
            backgroundColor: brand.accentTint,
            borderColor: brand.accent,
            borderWidth: 1,
            borderRadius: Radius.pill,
            paddingHorizontal: Spacing.three,
            paddingVertical: Spacing.one + 2,
          }}
        >
          <Text
            style={{
              color: brand.accent,
              fontSize: 12,
              fontWeight: "700",
              letterSpacing: 1.2,
            }}
          >
            PAISA LOG
          </Text>
        </View>

        <Text
          style={{
            color: semantic.label,
            fontSize: 28,
            fontWeight: "700",
            lineHeight: 34,
          }}
        >
          Quick Expense & Income Entry
        </Text>

        <Text
          style={{
            color: semantic.secondaryLabel,
            fontSize: 15,
            lineHeight: 22,
          }}
        >
          Sign in with the same Google account you use on the Paisa Log web app.
        </Text>

        {error ? (
          <Text style={{ color: brand.expense, fontSize: 14 }}>{error}</Text>
        ) : null}

        <Pressable
          style={({ pressed }) => ({
            marginTop: Spacing.two,
            backgroundColor: brand.accent,
            borderRadius: Radius.lg,
            borderCurve: "continuous",
            paddingVertical: Spacing.three,
            alignItems: "center",
            opacity: pressed ? 0.85 : 1,
          })}
          onPress={handleGoogleSignIn}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color={brand.onAccent} />
          ) : (
            <Text style={{ color: brand.onAccent, fontSize: 16, fontWeight: "700" }}>
              Continue with Google
            </Text>
          )}
        </Pressable>
      </View>
    </ScrollView>
    </GlassBackdrop>
  );
}
