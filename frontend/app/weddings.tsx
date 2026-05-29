import { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { useAuth } from "@/src/context/AuthContext";
import { api } from "@/src/api/client";
import { colors } from "@/src/theme/colors";

type Wedding = {
  id: string;
  name: string;
  bride_name?: string;
  groom_name?: string;
  wedding_date?: string;
  location?: string;
  owner_id: string;
  member_emails: string[];
};

export default function Weddings() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [weddings, setWeddings] = useState<Wedding[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api<{ weddings: Wedding[] }>("/weddings");
      setWeddings(data.weddings);
    } catch (e: any) {
      if (e.status === 401) router.replace("/login");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <SafeAreaView style={styles.center}><ActivityIndicator color={colors.primary} /></SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]} testID="weddings-screen">
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.overline}>WELCOME</Text>
          <Text style={styles.title}>{user?.name?.split(" ")[0] || "Friend"}</Text>
          {user?.role === "admin" && (
            <View style={styles.adminBadge}><Text style={styles.adminText}>ADMIN</Text></View>
          )}
        </View>
        <TouchableOpacity onPress={signOut} style={styles.iconBtn} testID="signout-button">
          <Ionicons name="log-out-outline" size={22} color={colors.text} />
        </TouchableOpacity>
      </View>

      <Text style={styles.section}>Your Weddings</Text>

      <FlatList
        data={weddings}
        keyExtractor={(w) => w.id}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={colors.primary} />}
        ListEmptyComponent={
          <View style={styles.empty} testID="weddings-empty">
            <Image
              source={{ uri: "https://images.unsplash.com/photo-1746309135627-8efcc760d0f8?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1MDZ8MHwxfHNlYXJjaHw0fHxwYXN0ZWwlMjBpbmRpYW4lMjB3ZWRkaW5nJTIwZmxvcmFsJTIwZGVjb3JhdGlvbnxlbnwwfHx8fDE3ODAwOTgzNjR8MA&ixlib=rb-4.1.0&q=85" }}
              style={styles.emptyImg}
            />
            <Text style={styles.emptyTitle}>No weddings yet</Text>
            <Text style={styles.emptySub}>
              {user?.role === "admin" ? "Tap the + button below to start planning a new wedding." : "Ask an admin to invite you to a wedding."}
            </Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.card}
            onPress={() => router.push(`/wedding/${item.id}/events`)}
            testID={`wedding-card-${item.id}`}
            activeOpacity={0.85}
          >
            <View style={styles.cardLeft}>
              <Ionicons name="heart" size={20} color={colors.blushText} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.cardTitle}>{item.name}</Text>
              {(item.bride_name || item.groom_name) ? (
                <Text style={styles.cardSub}>
                  {item.bride_name || "—"} <Text style={{ color: colors.gold }}>♥</Text> {item.groom_name || "—"}
                </Text>
              ) : null}
              <View style={styles.cardMeta}>
                {item.wedding_date ? (
                  <View style={styles.metaRow}><Ionicons name="calendar-outline" size={12} color={colors.textMuted} /><Text style={styles.metaText}>{item.wedding_date}</Text></View>
                ) : null}
                {item.location ? (
                  <View style={styles.metaRow}><Ionicons name="location-outline" size={12} color={colors.textMuted} /><Text style={styles.metaText} numberOfLines={1}>{item.location}</Text></View>
                ) : null}
              </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      />

      {user?.role === "admin" && (
        <TouchableOpacity style={styles.fab} onPress={() => setShowCreate(true)} testID="create-wedding-fab">
          <Ionicons name="add" size={28} color="#fff" />
        </TouchableOpacity>
      )}

      <CreateWeddingModal
        visible={showCreate}
        onClose={() => setShowCreate(false)}
        onCreated={() => { setShowCreate(false); load(); }}
      />
    </SafeAreaView>
  );
}

function CreateWeddingModal({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [bride, setBride] = useState("");
  const [groom, setGroom] = useState("");
  const [date, setDate] = useState("");
  const [location, setLocation] = useState("");
  const [saving, setSaving] = useState(false);

  const reset = () => { setName(""); setBride(""); setGroom(""); setDate(""); setLocation(""); };

  const submit = async () => {
    if (!name.trim()) { Alert.alert("Required", "Please enter a wedding name."); return; }
    setSaving(true);
    try {
      await api("/weddings", {
        method: "POST",
        body: { name: name.trim(), bride_name: bride.trim(), groom_name: groom.trim(), wedding_date: date.trim() || null, location: location.trim() },
      });
      reset();
      onCreated();
    } catch (e: any) {
      Alert.alert("Error", e.message || "Could not create");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={["top"]}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={onClose}><Text style={styles.cancel}>Cancel</Text></TouchableOpacity>
            <Text style={styles.modalTitle}>New Wedding</Text>
            <TouchableOpacity onPress={submit} disabled={saving} testID="save-wedding-button">
              <Text style={[styles.save, saving && { opacity: 0.4 }]}>Create</Text>
            </TouchableOpacity>
          </View>
          <View style={{ padding: 24, gap: 16 }}>
            <Field label="Wedding Name" value={name} onChangeText={setName} placeholder="e.g. Anaya & Rohan" testID="wedding-name-input" />
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}><Field label="Bride" value={bride} onChangeText={setBride} placeholder="Anaya" /></View>
              <View style={{ flex: 1 }}><Field label="Groom" value={groom} onChangeText={setGroom} placeholder="Rohan" /></View>
            </View>
            <Field label="Wedding Date" value={date} onChangeText={setDate} placeholder="2026-12-15" />
            <Field label="Primary Location" value={location} onChangeText={setLocation} placeholder="Jaipur, India" />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

function Field({ label, testID, ...props }: any) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>{label.toUpperCase()}</Text>
      <TextInput
        {...props}
        testID={testID}
        placeholderTextColor={colors.textFaint}
        style={styles.input}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.bg },
  header: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16, flexDirection: "row", alignItems: "center" },
  overline: { fontSize: 11, letterSpacing: 3, color: colors.textMuted, fontWeight: "600" },
  title: { fontSize: 38, color: colors.text, marginTop: 4, fontWeight: "300", letterSpacing: -0.8 },
  adminBadge: { backgroundColor: colors.goldBg, alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  adminText: { color: colors.gold, fontSize: 10, fontWeight: "700", letterSpacing: 2 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.border },
  section: { paddingHorizontal: 24, fontSize: 13, color: colors.textMuted, marginTop: 8, marginBottom: 12, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 18,
    marginBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cardLeft: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.blush, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontSize: 18, color: colors.text, fontWeight: "500" },
  cardSub: { fontSize: 13, color: colors.textMuted },
  cardMeta: { flexDirection: "row", gap: 12, marginTop: 4, flexWrap: "wrap" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { color: colors.textMuted, fontSize: 12 },
  empty: { alignItems: "center", paddingVertical: 60, paddingHorizontal: 24 },
  emptyImg: { width: 180, height: 180, borderRadius: 90, marginBottom: 24, opacity: 0.85 },
  emptyTitle: { fontSize: 22, color: colors.text, fontWeight: "400", marginBottom: 6 },
  emptySub: { color: colors.textMuted, textAlign: "center", lineHeight: 20, fontSize: 14 },
  fab: {
    position: "absolute", right: 24, bottom: 32, width: 60, height: 60, borderRadius: 30,
    backgroundColor: colors.text, alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 20, borderBottomWidth: 1, borderBottomColor: colors.border },
  modalTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
  cancel: { color: colors.textMuted, fontSize: 15 },
  save: { color: colors.text, fontSize: 15, fontWeight: "600" },
  fieldLabel: { fontSize: 10, letterSpacing: 2, color: colors.textMuted, fontWeight: "700" },
  input: {
    height: 54, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
    borderRadius: 14, paddingHorizontal: 16, fontSize: 16, color: colors.text,
  },
});
