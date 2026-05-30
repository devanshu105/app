import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, TextInput, KeyboardAvoidingView, Platform, ActivityIndicator, Alert,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api/client";
import { colors } from "@/src/theme/colors";
import { useAuth } from "@/src/context/AuthContext";

type Wedding = { id: string; name: string; owner_id: string; member_emails: string[] };

export default function MembersScreen() {
  const { id: weddingId } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const [wedding, setWedding] = useState<Wedding | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!weddingId) return;
    try {
      const data = await api<{ wedding: Wedding }>(`/weddings/${weddingId}`);
      setWedding(data.wedding);
    } catch (e) {
      console.warn("Load members failed", e);
    } finally { setLoading(false); }
  }, [weddingId]);

  useEffect(() => { if (weddingId) load(); }, [load, weddingId]);

  const invite = async () => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed.includes("@")) { Alert.alert("Invalid email"); return; }
    setBusy(true);
    try {
      const r = await api<{ wedding: Wedding }>(`/weddings/${weddingId}/invite`, { method: "POST", body: { email: trimmed } });
      setWedding(r.wedding);
      setEmail("");
    } catch (e: any) { Alert.alert("Error", e.message); }
    finally { setBusy(false); }
  };

  const remove = async (em: string) => {
    if (wedding && em === user?.email && wedding.owner_id !== user?.user_id) {
      Alert.alert("Remove yourself?", "You'll lose access.", [
        { text: "Cancel", style: "cancel" },
        { text: "Yes", style: "destructive", onPress: () => doRemove(em) },
      ]);
    } else {
      Alert.alert("Remove member?", em, [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => doRemove(em) },
      ]);
    }
  };

  const doRemove = async (em: string) => {
    const r = await api<{ wedding: Wedding }>(`/weddings/${weddingId}/remove-member`, { method: "POST", body: { email: em } });
    setWedding(r.wedding);
  };

  const deleteWedding = () => {
    Alert.alert("Delete Wedding?", "This will permanently remove all events, expenses & checklist items.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        await api(`/weddings/${weddingId}`, { method: "DELETE" });
        router.replace("/weddings");
      }},
    ]);
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;
  if (!wedding) return null;

  const canManage = wedding.owner_id === user?.user_id || user?.role === "admin";

  return (
    <View style={styles.container} testID="members-screen">
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        <View style={{ padding: 20 }}>
          <Text style={styles.overline}>COLLABORATORS</Text>
          <Text style={styles.bigTitle}>Members</Text>
          <Text style={styles.sub}>Invite family & planners by email. They'll see this wedding instantly after signing in with Google.</Text>
        </View>

        {canManage ? (
          <View style={{ paddingHorizontal: 20, marginBottom: 16 }}>
            <View style={styles.inviteRow}>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="friend@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
                placeholderTextColor={colors.textFaint}
                style={styles.input}
                testID="invite-email-input"
              />
              <TouchableOpacity onPress={invite} disabled={busy} style={[styles.inviteBtn, busy && { opacity: 0.5 }]} testID="invite-button">
                <Ionicons name="add" size={20} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        <FlatList
          data={wedding.member_emails}
          keyExtractor={(em) => em}
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 80 }}
          renderItem={({ item }) => (
            <View style={styles.memberRow}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{item[0]?.toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.memberEmail}>{item}</Text>
                {item === user?.email ? <Text style={styles.youTag}>YOU</Text> : null}
              </View>
              {canManage && wedding.member_emails.length > 1 ? (
                <TouchableOpacity onPress={() => remove(item)} testID={`remove-${item}`}>
                  <Ionicons name="close-circle" size={22} color={colors.textFaint} />
                </TouchableOpacity>
              ) : null}
            </View>
          )}
        />

        {canManage ? (
          <TouchableOpacity onPress={deleteWedding} style={styles.deleteBtn} testID="delete-wedding-button">
            <Ionicons name="trash-outline" size={18} color={colors.danger} />
            <Text style={styles.deleteText}>Delete this wedding</Text>
          </TouchableOpacity>
        ) : null}
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  overline: { fontSize: 10, letterSpacing: 2, color: colors.textMuted, fontWeight: "700" },
  bigTitle: { fontSize: 34, color: colors.text, fontWeight: "300", marginTop: 4, letterSpacing: -0.6 },
  sub: { color: colors.textMuted, marginTop: 8, fontSize: 14, lineHeight: 20 },
  inviteRow: { flexDirection: "row", gap: 10 },
  input: { flex: 1, height: 52, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 16, fontSize: 15, color: colors.text },
  inviteBtn: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.text, alignItems: "center", justifyContent: "center" },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.surface, padding: 14, borderRadius: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  avatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.blush, alignItems: "center", justifyContent: "center" },
  avatarText: { color: colors.blushText, fontWeight: "700" },
  memberEmail: { color: colors.text, fontSize: 14 },
  youTag: { color: colors.gold, fontSize: 10, letterSpacing: 1.5, fontWeight: "700", marginTop: 2 },
  deleteBtn: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, padding: 16, margin: 20, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  deleteText: { color: colors.danger, fontSize: 14, fontWeight: "600" },
});
