import React from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { useAuth } from "@/features/auth/auth-context";
import { LoginScreen } from "@/features/auth/login-screen";
import { VaultUnlockScreen } from "@/features/auth/vault-unlock-screen";

export function AuthGate({ children }: { children: React.ReactNode }) {
  const { user, loading, isVaultUnlocked } = useAuth();

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color="#38bdf8" />
      </View>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  if (!isVaultUnlocked) {
    return <VaultUnlockScreen />;
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: "#090d16",
    alignItems: "center",
    justifyContent: "center",
  },
});
