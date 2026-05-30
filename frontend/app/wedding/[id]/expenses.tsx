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
type Expense = {
  id: string; event_id?: string | null; category: string; item: string; amount: number; paid: boolean; notes?: string;
};

const formatINR = (n: number) =>
  "₹" + Math.round(n).toLocaleString("en-IN");

export default function ExpensesScreen() {
  const local = useLocalSearchParams<{ id: string }>();
  const global = useGlobalSearchParams<{ id: string }>();
  const weddingId = local.id || global.id;
  const [events, setEvents] = useState<Event[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [filterEventId, setFilterEventId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!weddingId) return;
    try {
      const [ev, ex] = await Promise.all([
        api<{ events: Event[] }>(`/weddings/${weddingId}/events`),
        api<{ expenses: Expense[] }>(`/weddings/${weddingId}/expenses`),
      ]);
      setEvents(ev.events);
      setExpenses(ex.expenses);
    } catch (e) {
      console.warn("Load expenses failed", e);
    } finally { setLoading(false); setRefreshing(false); }
  }, [weddingId]);

  useEffect(() => { if (weddingId) load(); }, [load, weddingId]);

  const filtered = useMemo(
    () => filterEventId ? expenses.filter((e) => e.event_id === filterEventId) : expenses,
    [filterEventId, expenses],
  );

  const total = filtered.reduce((s, e) => s + e.amount, 0);
  const paidTotal = filtered.filter((e) => e.paid).reduce((s, e) => s + e.amount, 0);

  const remove = (item: Expense) => {
    Alert.alert("Delete expense?", item.item, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        await api(`/weddings/${weddingId}/expenses/${item.id}`, { method: "DELETE" });
        load();
      }},
    ]);
  };

  const togglePaid = async (item: Expense) => {
    await api(`/weddings/${weddingId}/expenses/${item.id}`, {
      method: "PUT",
      body: { event_id: item.event_id, category: item.category, item: item.item, amount: item.amount, paid: !item.paid, notes: item.notes || "" },
    });
    load();
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>;

  return (
    <View style={styles.container} testID="expenses-screen">
      <FlatList
        data={filtered}
        keyExtractor={(e) => e.id}
        contentContainerStyle={{ padding: 20, paddingBottom: 120 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
        ListHeaderComponent={
          <View style={{ marginBottom: 16, gap: 16 }}>
            <View>
              <Text style={styles.overline}>BUDGET</Text>
              <Text style={styles.bigTitle}>Expenses</Text>
            </View>

            <View style={styles.metricsRow}>
              <View style={[styles.metricCard, { backgroundColor: colors.surface }]}>
                <Text style={styles.metricLabel}>TOTAL</Text>
                <Text style={styles.metricValue} testID="total-amount">{formatINR(total)}</Text>
              </View>
              <View style={[styles.metricCard, { backgroundColor: colors.goldBg }]}>
                <Text style={[styles.metricLabel, { color: colors.gold }]}>PAID</Text>
                <Text style={[styles.metricValue, { color: colors.gold }]} testID="paid-amount">{formatINR(paidTotal)}</Text>
              </View>
              <View style={[styles.metricCard, { backgroundColor: colors.blush }]}>
                <Text style={[styles.metricLabel, { color: colors.blushText }]}>DUE</Text>
                <Text style={[styles.metricValue, { color: colors.blushText }]}>{formatINR(total - paidTotal)}</Text>
              </View>
            </View>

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
            <Image source={{ uri: "https://static.prod-images.emergentagent.com/jobs/2ee02b9f-4d62-41ef-93f9-bc8cfd0c4cf4/images/6878852a6dd999d7e3cacd34d5001f69b0ac0bd5c5b143a8915c840a10b588b7.png" }} style={styles.emptyImg} />
            <Text style={styles.emptyTitle}>Start your budget</Text>
            <Text style={styles.emptySub}>Track every expense from venue to vidaai.</Text>
          </View>
        }
        renderItem={({ item }) => {
          const event = events.find((e) => e.id === item.event_id);
          return (
            <TouchableOpacity
              onPress={() => { setEditing(item); setShowForm(true); }}
              onLongPress={() => remove(item)}
              style={styles.expenseCard}
              testID={`expense-${item.id}`}
              activeOpacity={0.85}
            >
              <TouchableOpacity onPress={() => togglePaid(item)} style={[styles.checkbox, item.paid && styles.checkboxOn]} testID={`expense-toggle-${item.id}`}>
                {item.paid ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}
              </TouchableOpacity>
              <View style={{ flex: 1 }}>
                <Text style={[styles.expItem, item.paid && { textDecorationLine: "line-through", opacity: 0.5 }]}>{item.item}</Text>
                <View style={{ flexDirection: "row", gap: 6, marginTop: 4, alignItems: "center" }}>
                  <View style={styles.categoryPill}><Text style={styles.categoryText}>{item.category}</Text></View>
                  {event ? <Text style={styles.expEvent}>· {event.name}</Text> : null}
                </View>
              </View>
              <Text style={styles.expAmount}>{formatINR(item.amount)}</Text>
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity style={styles.fab} onPress={() => { setEditing(null); setShowForm(true); }} testID="add-expense-fab">
        <Ionicons name="add" size={28} color="#fff" />
      </TouchableOpacity>

      <ExpenseForm
        visible={showForm}
        editing={editing}
        weddingId={weddingId!}
        events={events}
        defaultEventId={filterEventId}
        onClose={() => setShowForm(false)}
        onSaved={() => { setShowForm(false); load(); }}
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

function ExpenseForm({ visible, editing, weddingId, events, defaultEventId, onClose, onSaved }: any) {
  const [eventId, setEventId] = useState<string | null>(null);
  const [category, setCategory] = useState("Venue");
  const [item, setItem] = useState("");
  const [amount, setAmount] = useState("");
  const [paid, setPaid] = useState(false);
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setEventId(editing?.event_id ?? defaultEventId ?? null);
      setCategory(editing?.category || "Venue");
      setItem(editing?.item || "");
      setAmount(editing ? String(editing.amount) : "");
      setPaid(!!editing?.paid);
      setNotes(editing?.notes || "");
    }
  }, [visible, editing, defaultEventId]);

  const save = async () => {
    const amt = parseFloat(amount);
    if (!item.trim()) { Alert.alert("Required", "Item name"); return; }
    if (isNaN(amt) || amt < 0) { Alert.alert("Invalid amount"); return; }
    setSaving(true);
    try {
      const body = { event_id: eventId, category: category.trim() || "Other", item: item.trim(), amount: amt, paid, notes: notes.trim() };
      if (editing) {
        await api(`/weddings/${weddingId}/expenses/${editing.id}`, { method: "PUT", body });
      } else {
        await api(`/weddings/${weddingId}/expenses`, { method: "POST", body });
      }
      onSaved();
    } catch (e: any) { Alert.alert("Error", e.message); }
    finally { setSaving(false); }
  };

  const categories = ["Venue", "Catering", "Outfits", "Jewelry", "Decor", "Photography", "Music", "Travel", "Gifts", "Other"];

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={onClose}><Text style={styles.cancel}>Cancel</Text></TouchableOpacity>
            <Text style={styles.modalTitle}>{editing ? "Edit Expense" : "New Expense"}</Text>
            <TouchableOpacity onPress={save} disabled={saving} testID="save-expense-button"><Text style={[styles.save, saving && { opacity: 0.4 }]}>Save</Text></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 60 }}>
            <Field label="Item" value={item} onChangeText={setItem} placeholder="Banquet booking" testID="expense-item-input" />
            <Field label="Amount (₹)" value={amount} onChangeText={setAmount} placeholder="50000" keyboardType="numeric" testID="expense-amount-input" />

            <Text style={styles.fieldLabel}>CATEGORY</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {categories.map((c) => (
                <TouchableOpacity key={c} onPress={() => setCategory(c)} style={[styles.chip, category === c && styles.chipActive]}>
                  <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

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

            <Field label="Notes" value={notes} onChangeText={setNotes} placeholder="Optional notes" multiline />

            <TouchableOpacity style={styles.paidToggle} onPress={() => setPaid(!paid)} testID="expense-paid-toggle">
              <View style={[styles.checkbox, paid && styles.checkboxOn]}>{paid ? <Ionicons name="checkmark" size={14} color="#fff" /> : null}</View>
              <Text style={{ color: colors.text, fontSize: 15 }}>Marked as paid</Text>
            </TouchableOpacity>
          </ScrollView>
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
        style={[styles.input, multiline && { height: 80, paddingTop: 14, textAlignVertical: "top" }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  overline: { fontSize: 10, letterSpacing: 2, color: colors.textMuted, fontWeight: "700" },
  bigTitle: { fontSize: 34, color: colors.text, fontWeight: "300", marginTop: 4, letterSpacing: -0.6 },
  metricsRow: { flexDirection: "row", gap: 10 },
  metricCard: { flex: 1, padding: 14, borderRadius: 18, borderWidth: 1, borderColor: colors.border },
  metricLabel: { fontSize: 10, letterSpacing: 1.5, color: colors.textMuted, fontWeight: "700" },
  metricValue: { fontSize: 20, color: colors.text, fontWeight: "500", marginTop: 6, letterSpacing: -0.3 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.textMuted, fontSize: 13, fontWeight: "500" },
  chipTextActive: { color: "#fff" },
  expenseCard: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: colors.surface, padding: 16, borderRadius: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  checkboxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  expItem: { color: colors.text, fontSize: 15, fontWeight: "500" },
  categoryPill: { backgroundColor: colors.surfaceMuted, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  categoryText: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
  expEvent: { color: colors.textMuted, fontSize: 12 },
  expAmount: { color: colors.text, fontSize: 15, fontWeight: "600", letterSpacing: -0.2 },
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
  paidToggle: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 },
});
