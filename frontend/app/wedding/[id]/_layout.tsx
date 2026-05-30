import { Tabs, useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useState } from "react";

import { colors } from "@/src/theme/colors";
import { api } from "@/src/api/client";

type Wedding = { id: string; name: string; bride_name?: string; groom_name?: string; wedding_date?: string };

export default function WeddingLayout() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const [wedding, setWedding] = useState<Wedding | null>(null);

  useEffect(() => {
    if (!id) return;
    api<{ wedding: Wedding }>(`/weddings/${id}`)
      .then((d) => setWedding(d.wedding))
      .catch((e) => { console.warn("Wedding header load failed", e); });
  }, [id]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SafeAreaView edges={["top"]} style={{ backgroundColor: colors.bg }}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.replace("/weddings")} style={styles.back} testID="back-to-weddings">
            <Ionicons name="chevron-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: "center" }}>
            <Text style={styles.overline}>WEDDING</Text>
            <Text style={styles.title} numberOfLines={1}>{wedding?.name || "..."}</Text>
          </View>
          <TouchableOpacity onPress={() => router.push(`/wedding/${id}/members`)} style={styles.back} testID="open-members">
            <Ionicons name="people-outline" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            height: 78,
            paddingTop: 8,
            paddingBottom: 18,
          },
          tabBarActiveTintColor: colors.text,
          tabBarInactiveTintColor: colors.textFaint,
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600", letterSpacing: 0.5 },
        }}
      >
        <Tabs.Screen name="events" options={{ title: "Events", tabBarIcon: ({ color }) => <Ionicons name="calendar-outline" size={22} color={color} /> }} />
        <Tabs.Screen name="expenses" options={{ title: "Budget", tabBarIcon: ({ color }) => <Ionicons name="wallet-outline" size={22} color={color} /> }} />
        <Tabs.Screen name="checklist" options={{ title: "Checklist", tabBarIcon: ({ color }) => <Ionicons name="checkbox-outline" size={22} color={color} /> }} />
        <Tabs.Screen name="members" options={{ href: null }} />
      </Tabs>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 10 },
  back: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  overline: { fontSize: 10, letterSpacing: 2, color: colors.textMuted, fontWeight: "600" },
  title: { fontSize: 18, color: colors.text, fontWeight: "500", maxWidth: 220 },
});
