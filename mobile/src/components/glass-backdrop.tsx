import React from "react";
import { StyleSheet, View } from "react-native";
import { useAppTheme } from "@/constants/theme";

export function GlassBackdrop({ children }: { children: React.ReactNode }) {
  const { scheme, semantic } = useAppTheme();
  const isDark = scheme === "dark";

  const auroraGradient = isDark
    ? `
      radial-gradient(circle at 12% 10%, rgba(99, 102, 241, 0.24) 0%, transparent 52%),
      radial-gradient(circle at 88% 18%, rgba(56, 189, 248, 0.18) 0%, transparent 48%),
      radial-gradient(circle at 22% 85%, rgba(16, 185, 129, 0.10) 0%, transparent 50%),
      radial-gradient(circle at 82% 78%, rgba(168, 85, 247, 0.14) 0%, transparent 50%),
      linear-gradient(160deg, #0b0d14 0%, #0e0e0e 55%, #090d12 100%)
    `
    : `
      radial-gradient(circle at 12% 10%, rgba(99, 102, 241, 0.14) 0%, transparent 52%),
      radial-gradient(circle at 88% 18%, rgba(56, 189, 248, 0.14) 0%, transparent 48%),
      radial-gradient(circle at 22% 85%, rgba(5, 150, 105, 0.10) 0%, transparent 50%),
      linear-gradient(160deg, #f4f7ff 0%, #f4f6fb 55%, #eef4f7 100%)
    `;

  return (
    <View
      style={[
        styles.root,
        {
          backgroundColor: semantic.background,
          experimental_backgroundImage: auroraGradient,
        },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
