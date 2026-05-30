import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View, Text, StyleSheet, TouchableOpacity, FlatList, Modal, TextInput,
  KeyboardAvoidingView, Platform, ActivityIndicator, Alert, Image, ScrollView, RefreshControl,
} from "react-native";
import { useLocalSearchParams, useGlobalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { api } from "@/src/api/client";
import { colors } from "@/src/theme/colors";

type Event = { id: string; name: string; color?: string };
type Item = { id: string; event_id?: string | null; title: string; done: boolean; assignee?: string };

export default function ChecklistScreen() {
  const local = useLocalSearchParams<{ id: string }>();
  const global = useGlobalSearchParams<{ id: string }>();
  const weddingId = local.id || global.id;
  const [events, setEvents] = useState<Event[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Item | null>(null);
  const [filterEventId, setFilterEventId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!weddingId) return;
    try {
      const [ev, it] = await Promise.all([
        api<{ events: Event[] }>(`/weddings/${weddingId}/events`),
        api<{ items: Item[] }>(`/weddings/${weddingId}/checklist`),
      ]);
      setEvents(ev.events);
      setItems(it.items);
    } catch (e) {
      console.warn("Load checklist failed", e);
    } finally { setLoading(false); setRefreshing(false); }
  }, [weddingId]);

  useEffect(() => { if (weddingId) load(); }, [load, weddingId]);

  const filtered = useMemo(
    () => filterEventId ? items.filter((i) => i.event_id === filterEventId) : items,
    [filterEventId, items],
  );

  const doneCount = filtered.filter((i) => i.done).length;
  const totalCount = filtered.length;
  const progress = totalCount ? doneCount / totalCount : 0;

  const toggle = async (it: Item) => {
    setItems((prev) => prev.map((p) => p.id === it.id ? { ...p, done: !p.done } : p));
    try {
      await api(`/weddings/${weddingId}/checklist/${it.id}`, { method: "PUT", body: { done: !it.done } });
    } catch (e) { console.warn("toggle failed", e); }
  };

  const remove = (it: Item) => {
    Alert.alert("Delete?", it.title, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        await api(`/weddings/${weddingId}/checklist/${it.id}`, { method: "DELETE" });
        load();
      }},
    ]);
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;

  return (
    <View style={styles.container} testID="checklist-screen">
      <FlatList
        data={filtered}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 16, gap: 14 }}>
            <View>
              <Text style={styles.overline}>TO-DO</Text>
              <Text style={styles.bigTitle}>Checklist</Text>
            </View>
            {totalCount > 0 ? (
              <View style={styles.progressCard}>
                <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
                  <Text style={styles.progressLabel}>{doneCount} of {totalCount} complete</Text>
                  <Text style={styles.progressLabel}>{Math.round(progress * 100)}%</Text>
                </View>
                <View style={styles.progressTrack}>
                  <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
                </View>
              </View>
            ) : null}

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              <FilterChip label="All" active={!filterEventId} onPress={() => setFilterEventId(null)} />
              {events.map((e) => (
                <FilterChip key={e.id} label={e.name} active={filterEventId === e.id} onPress={() => setFilterEventId(e.id)} />
              ))}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Image source={{ uri: "https://static.prod-images.emergentagent.com/jobs/2ee02b9f-4d62-41ef-93f9-bc8cfd0c4cf4/images/6de2cbe1d7e6b93ae9f094ce581049308ce996c45c4b4e03a2452bd96de08dab.png" }} style={styles.emptyImg} />
            <Text style={styles.emptyTitle}>Your checklist awaits</Text>
            <Text style={styles.emptySub}>Add things to buy, book or coordinate.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const event = events.find((e) => e.id === item.event_id);
          return (
            <View style={styles.row} testID={`checklist-item-${item.id}`}>
              <TouchableOpacity onPress={() => toggle(item)} style={[styles.checkbox, item.done && styles.checkboxOn]} testID={`checklist-toggle-${item.id}`}>
                {item.done ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
              </TouchableOpacity>
              <TouchableOpacity
                style={{ flex: 1 }}
                onPress={() => { setEditing(item); setShowForm(true); }}
                onLongPress={() => remove(item)}
                activeOpacity={0.7}
              >
                <Text style={[styles.title, item.done && { textDecorationLine: "line-through", color: colors.textMuted }]}>{item.title}</Text>
                {(event || item.assignee) ? (
                  <View style={{ flexDirection: "row", gap: 8, marginTop: 4, flexWrap: "wrap" }}>
                    {event ? <Text style={styles.metaText}>· {event.name}</Text> : null}
                    {item.assignee ? <Text style={styles.metaText}>· {item.assignee}</Text> : null}
                  </View>
                ) : null}
              </TouchableOpacity>
              <TouchableOpacity onPress={() => { setEditing(item); setShowForm(true); }} style={styles.editIcon} testID={`checklist-edit-${item.id}`}>
                <Ionicons name="pencil" size={16} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
          );
        }}
      />

      <TouchableOpacity style={styles.fab} onPress={() => { setEditing(null); setShowForm(true); }} testID="add-checklist-fab">
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      <ChecklistForm
        visible={showForm}
        editing={editing}
        weddingId={weddingId!}
        events={events}
        defaultEventId={filterEventId}
        onClose={() => setShowForm(false)}
        onSaved={() => { setShowForm(false); load(); }}
        onDelete={editing ? () => { setShowForm(false); remove(editing); } : undefined}
      />
    </View>
  );
}

function FilterChip({ label, active, onPress }: any) {
  return (
    <TouchableOpacity onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function ChecklistForm({ visible, editing, weddingId, events, defaultEventId, onClose, onSaved, onDelete }: any) {
  const [title, setTitle] = useState("");
  const [assignee, setAssignee] = useState("");
  const [eventId, setEventId] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setTitle(editing?.title || "");
      setAssignee(editing?.assignee || "");
      setEventId(editing?.event_id ?? defaultEventId ?? null);
      setDone(!!editing?.done);
    }
  }, [visible, editing, defaultEventId]);

  const save = async () => {
    if (!title.trim()) { Alert.alert("Required", "Title needed"); return; }
    setSaving(true);
    try {
      if (editing) {
        await api(`/weddings/${weddingId}/checklist/${editing.id}`, {
          method: "PUT",
          body: { title: title.trim(), assignee: assignee.trim(), done },
        });
      } else {
        await api(`/weddings/${weddingId}/checklist`, {
          method: "POST",
          body: { title: title.trim(), assignee: assignee.trim(), event_id: eventId },
        });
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
            <Text style={styles.modalTitle}>{editing ? "Edit Task" : "New Task"}</Text>
            <TouchableOpacity onPress={save} disabled={saving} testID="save-checklist-button"><Text style={[styles.save, saving && { opacity: 0.4 }]}>Save</Text></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 80 }}>
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>TITLE</Text>
              <TextInput value={title} onChangeText={setTitle} placeholder="Book mehendi artist" placeholderTextColor={colors.textFaint} style={styles.input} testID="checklist-title-input" />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={styles.fieldLabel}>ASSIGNEE (OPTIONAL)</Text>
              <TextInput value={assignee} onChangeText={setAssignee} placeholder="Priya" placeholderTextColor={colors.textFaint} style={styles.input} />
            </View>
            {!editing ? (
              <View style={{ gap: 8 }}>
                <Text style={styles.fieldLabel}>LINK TO EVENT</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  <TouchableOpacity onPress={() => setEventId(null)} style={[styles.chip, !eventId && styles.chipActive]}>
                    <Text style={[styles.chipText, !eventId && styles.chipTextActive]}>None</Text>
                  </TouchableOpacity>
                  {events.map((e: Event) => (
                    <TouchableOpacity key={e.id} onPress={() => setEventId(e.id)} style={[styles.chip, eventId === e.id && styles.chipActive]}>
                      <Text style={[styles.chipText, eventId === e.id && styles.chipTextActive]}>{e.name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            ) : null}

            {editing ? (
              <TouchableOpacity style={styles.doneToggle} onPress={() => setDone(!done)}>
                <View style={[styles.checkbox, done && styles.checkboxOn]}>{done ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}</View>
                <Text style={{ color: colors.text, fontSize: 15 }}>Mark as complete</Text>
              </TouchableOpacity>
            ) : null}

            {editing && onDelete ? (
              <TouchableOpacity onPress={onDelete} style={styles.deleteBtn} testID="delete-checklist-button">
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
                <Text style={styles.deleteText}>Delete task</Text>
              </TouchableOpacity>
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  overline: { fontSize: 10, letterSpacing: 2, color: colors.textMuted, fontWeight: "700" },
  bigTitle: { fontSize: 34, color: colors.text, fontWeight: "300", marginTop: 4, letterSpacing: -0.6 },
  progressCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, borderWidth: 1, borderColor: colors.border },
  progressLabel: { color: colors.textMuted, fontSize: 12, fontWeight: "600" },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  progressFill: { height: 6, backgroundColor: colors.primary },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.textMuted, fontSize: 13, fontWeight: "500" },
  chipTextActive: { color: "#fff" },
  row: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, borderRadius: 16, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: colors.border },
  checkbox: { width: 24, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  title: { color: colors.text, fontSize: 15, fontWeight: "500" },
  metaText: { color: colors.textMuted, fontSize: 12 },
  editIcon: { padding: 6 },
  empty: { alignItems: "center", paddingVertical: 40 },
  emptyImg: { width: 200, height: 200, marginBottom: 18, resizeMode: "contain" },
  emptyTitle: { fontSize: 22, color: colors.text, fontWeight: "400", marginBottom: 4 },
  emptySub: { color: colors.textMuted, fontSize: 14 },
  fab: { position: "absolute", right: 22, bottom: 22, width: 58, height: 58, borderRadius: 29, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 18, borderBottomWidth: 1, borderBottomColor: colors.border, paddingTop: 48 },
  modalTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
  cancel: { color: colors.textMuted, fontSize: 15 },
  save: { color: colors.text, fontSize: 15, fontWeight: "600" },
  fieldLabel: { fontSize: 10, letterSpacing: 2, color: colors.textMuted, fontWeight: "700" },
  input: { height: 52, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, borderRadius: 14, paddingHorizontal: 16, fontSize: 16, color: colors.text },
  doneToggle: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
  deleteBtn: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, padding: 14, marginTop: 18, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  deleteText: { color: colors.danger, fontSize: 14, fontWeight: "600" },
});
