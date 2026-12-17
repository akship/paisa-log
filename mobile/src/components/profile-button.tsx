import { Image } from "expo-image";
import React, { useState } from "react";
import { Modal, Pressable, Text } from "react-native";
import { Radius, useAppTheme } from "@/constants/theme";
import { useAuth } from "@/features/auth/auth-context";
import { ProfileScreen } from "@/screens/profile";

export function ProfileAvatarButton() {
  const { user, preferences } = useAuth();
  const { brand } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [imgError, setImgError] = useState(false);

  const displayName = preferences?.customDisplayName || user?.displayName || "Paisa Log";
  const initial = displayName.trim().charAt(0).toUpperCase() || "P";
  const photoUrl = !imgError ? user?.photoURL : null;

  return (
    <>
      <Pressable
        style={({ pressed }) => ({
          width: 34,
          height: 34,
          borderRadius: Radius.pill,
          backgroundColor: brand.accentTint,
          borderWidth: 1,
          borderColor: brand.accent,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
          opacity: pressed ? 0.75 : 1,
        })}
        onPress={() => setOpen(true)}
        accessibilityLabel="Open Profile & Settings"
      >
        {photoUrl ? (
          <Image
            source={{ uri: photoUrl }}
            style={{ width: 34, height: 34 }}
            contentFit="cover"
            alt={`${displayName} avatar`}
            onError={() => setImgError(true)}
          />
        ) : (
          <Text style={{ color: brand.accent, fontSize: 14, fontWeight: "800" }}>
            {initial}
          </Text>
        )}
      </Pressable>

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <ProfileScreen onClose={() => setOpen(false)} />
      </Modal>
    </>
  );
}
