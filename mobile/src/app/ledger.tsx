import React from "react";
import { Text, View } from "react-native";
import { GlassBackdrop } from "@/components/glass-backdrop";
import { ProfileAvatarButton } from "@/components/profile-button";
import { Spacing, useAppTheme } from "@/constants/theme";
import { LedgerView } from "@/screens/recent/ledger-view";

export default function LedgerRoute() {
  const { semantic } = useAppTheme();

  const header = (
    <View
      style={{
        flexDirection: "row",
        justifyContent: "space-between",
        alignItems: "center",
        paddingVertical: Spacing.one,
        gap: Spacing.two,
      }}
    >
      <View style={{ flex: 1 }}>
        <Text style={{ color: semantic.label, fontSize: 22, fontWeight: "700" }}>Ledger</Text>
        <Text style={{ color: semantic.secondaryLabel, fontSize: 12, marginTop: 2 }}>
          Consolidated balance sheet & monthly tally
        </Text>
      </View>
      <ProfileAvatarButton />
    </View>
  );

  return (
    <GlassBackdrop>
      <LedgerView header={header} />
    </GlassBackdrop>
  );
}
