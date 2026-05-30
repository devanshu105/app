import { useCallback, useEffect, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, Modal, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Image, RefreshControl,
} from "react-native";
import { useLocalSearchParams, useGlobalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api/client";
import { colors, eventPalette } from "@/src/theme/colors";

type Event = {
  id: string; name: string; date?: string; time?: string; venue?: string; notes?: string; color?: string;
};

export default function EventsScreen() {
  const local = useLocalSearchParams<{ id: string }>();
  const global = useGlobalSearchParams<{ id: string }>();
  const weddingId = local.id || global.id;
  const [events, setEvents] = useState<Event[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Event | null>(null);

  const load = useCallback(async () => {
    if (!weddingId) return;
    try {
      const data = await api<{ events: Event[] }>(`/weddings/${weddingId}/events`);
      setEvents(data.events);
    } catch (e) {
      console.warn("Load events failed", e);
    } finally { setLoading(false); setRefreshing(false); }
  }, [weddingId]);

  useEffect(() => { if (weddingId) load(); }, [load, weddingId]);

  const remove = (item: Event) => {
    Alert.alert("Delete event?", item.name, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        await api(`/weddings/${weddingId}/events/${item.id}`, { method: "DELETE" });
        load();
      }},
    ]);
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;

  return (
    <View style={styles.container} testID="events-screen">
      <FlatList
        data={events}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 16 }}>
            <Text style={styles.overline}>CEREMONIES</Text>
            <Text style={styles.bigTitle}>Events</Text>
            <Text style={styles.sub}>Build the timeline of every ceremony.</Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Image source={{ uri: "https://static.prod-images.emergentagent.com/jobs/2ee02b9f-4d62-41ef-93f9-bc8cfd0c4cf4/images/0977988fef7e2aab9cd7b15694de6c2fea6b06b340ca9da297f3766f7cda58b5.png" }} style={styles.emptyImg} />
            <Text style={styles.emptyTitle}>No events yet</Text>
            <Text style={styles.emptySub}>Add Haldi, Mehendi, Sangeet, the big day & more.</Text>
          </View>
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => { setEditing(item); setShowForm(true); }}
            onLongPress={() => remove(item)}
            style={[styles.eventCard, { backgroundColor: item.color || colors.blush }]}
            testID={`event-${item.id}`}
            activeOpacity={0.85}
          >
            <View style={styles.eventBar} />
            <View style={{ flex: 1 }}>
              <Text style={styles.eventName}>{item.name}</Text>
              <View style={styles.eventMeta}>
                {item.date ? <View style={styles.metaRow}><Ionicons name="calendar-outline" size={13} color={colors.text} /><Text style={styles.metaText}>{item.date}</Text></View> : null}
                {item.time ? <View style={styles.metaRow}><Ionicons name="time-outline" size={13} color={colors.text} /><Text style={styles.metaText}>{item.time}</Text></View> : null}
                {item.venue ? <View style={styles.metaRow}><Ionicons name="location-outline" size={13} color={colors.text} /><Text style={styles.metaText} numberOfLines={1}>{item.venue}</Text></View> : null}
              </View>
              {item.notes ? <Text style={styles.eventNotes} numberOfLines={2}>{item.notes}</Text> : null}
            </View>
          </TouchableOpacity>
        )}
      />

      <TouchableOpacity style={styles.fab} onPress={() => { setEditing(null); setShowForm(true); }} testID="add-event-fab">
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      <EventForm
        visible={showForm}
        editing={editing}
        weddingId={weddingId!}
        onClose={() => setShowForm(false)}
        onSaved={() => { setShowForm(false); load(); }}
      />
    </View>
  );
}

function EventForm({ visible, editing, weddingId, onClose, onSaved }: any) {
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [venue, setVenue] = useState("");
  const [notes, setNotes] = useState("");
  const [color, setColor] = useState(eventPalette[0]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setName(editing?.name || "");
      setDate(editing?.date || "");
      setTime(editing?.time || "");
      setVenue(editing?.venue || "");
      setNotes(editing?.notes || "");
      setColor(editing?.color || eventPalette[0]);
    }
  }, [visible, editing]);

  const save = async () => {
    if (!name.trim()) { Alert.alert("Required", "Event name is required"); return; }
    setSaving(true);
    try {
      const body = { name: name.trim(), date: date.trim() || null, time: time.trim() || null, venue: venue.trim(), notes: notes.trim(), color };
      if (editing) {
        await api(`/weddings/${weddingId}/events/${editing.id}`, { method: "PUT", body });
      } else {
        await api(`/weddings/${weddingId}/events`, { method: "POST", body });
      }
      onSaved();
    } catch (e: any) { Alert.alert("Error", e.message); }
    finally { setSaving(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={onClose}><Text style={styles.cancel}>Cancel</Text></TouchableOpacity>
            <Text style={styles.modalTitle}>{editing ? "Edit Event" : "New Event"}</Text>
            <TouchableOpacity onPress={save} disabled={saving} testID="save-event-button"><Text style={[styles.save, saving && { opacity: 0.4 }]}>Save</Text></TouchableOpacity>
          </View>
          <View style={{ padding: 20, gap: 14 }}>
            <Field label="Name" value={name} onChangeText={setName} placeholder="Haldi Ceremony" testID="event-name-input" />
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}><Field label="Date" value={date} onChangeText={setDate} placeholder="2026-12-14" /></View>
              <View style={{ flex: 1 }}><Field label="Time" value={time} onChangeText={setTime} placeholder="10:00 AM" /></View>
            </View>
            <Field label="Venue" value={venue} onChangeText={setVenue} placeholder="Family home, Jaipur" />
            <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Dress code, rituals…" multiline />
            <View>
              <Text style={styles.fieldLabel}>COLOR</Text>
              <View style={{ flexDirection: "row", gap: 10, marginTop: 8, flexWrap: "wrap" }}>
                {eventPalette.map((c) => (
                  <TouchableOpacity
                    key={c}
                    onPress={() => setColor(c)}
                    style={[styles.swatch, { backgroundColor: c }, color === c && styles.swatchActive]}
                    testID={`color-${c}`}
                  />
                ))}
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

function Field({ label, testID, multiline, ...props }: any) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.fieldLabel}>{label.toUpperCase()}</Text>
      <TextInput
        {...props}
        multiline={multiline}
        testID={testID}
        placeholderTextColor={colors.textFaint}
        style={[styles.input, multiline && { height: 90, paddingTop: 14, textAlignVertical: "top" }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  overline: { fontSize: 10, letterSpacing: 2, color: colors.textMuted, fontWeight: "700" },
  bigTitle: { fontSize: 34, color: colors.text, fontWeight: "300", marginTop: 4, letterSpacing: -0.6 },
  sub: { color: colors.textMuted, marginTop: 4, fontSize: 14 },
  eventCard: { borderRadius: 22, padding: 18, marginBottom: 12, flexDirection: "row", gap: 14, alignItems: "flex-start" },
  eventBar: { width: 4, alignSelf: "stretch", borderRadius: 2, backgroundColor: "rgba(44,48,46,0.25)" },
  eventName: { fontSize: 19, color: colors.text, fontWeight: "500" },
  eventMeta: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 8 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  metaText: { color: colors.text, fontSize: 12 },
  eventNotes: { color: colors.text, opacity: 0.75, marginTop: 8, fontSize: 13, lineHeight: 19 },
  empty: { alignItems: "center", paddingVertical: 40 },
  emptyImg: { width: 200, height: 200, marginBottom: 18, resizeMode: "contain" },
  emptyTitle: { fontSize: 22, color: colors.text, fontWeight: "400", marginBottom: 4 },
  emptySub: { color: colors.textMuted, fontSize: 14 },
  fab: {
    position: "absolute", right: 22, bottom: 22, width: 58, height: 58, borderRadius: 29,
    backgroundColor: colors.text, alignItems: "center", justifyContent: "center",
    shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6,
  },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 18, borderBottomWidth: 1, borderBottomColor: colors.border, paddingTop: 48 },
  modalTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
  cancel: { color: colors.textMuted, fontSize: 15 },
  save: { color: colors.text, fontSize: 15, fontWeight: "600" },
  fieldLabel: { fontSize: 10, letterSpacing: 2, color: colors.textMuted, fontWeight: "700" },
  input: { height: 52, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 16, fontSize: 16, color: colors.text },
  swatch: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: "transparent" },
  swatchActive: { borderColor: colors.text },
});
