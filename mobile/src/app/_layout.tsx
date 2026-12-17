import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect } from "react";
import { useColorScheme } from "react-native";

import AppTabs from "@/components/app-tabs";
import { AuthProvider } from "@/features/auth/auth-context";
import { AuthGate } from "@/features/auth/auth-gate";
import { PortfolioProvider } from "@/features/portfolio/portfolio-context";
import { TransactionsProvider } from "@/features/transactions/transactions-context";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <AuthGate>
          <TransactionsProvider>
            <PortfolioProvider>
              <AppTabs />
            </PortfolioProvider>
          </TransactionsProvider>
        </AuthGate>
      </AuthProvider>
    </ThemeProvider>
  );
}
