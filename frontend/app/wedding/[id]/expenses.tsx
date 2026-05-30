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
  id: string;
  event_id?: string | null;
  category: string;
  item: string;
  amount: number;
  paid_amount: number;
  paid: boolean;
  notes?: string;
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
  const [payingFor, setPayingFor] = useState<Expense | null>(null);
  const [filterEventId, setFilterEventId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!weddingId) return;
    try {
      const [ev, ex] = await Promise.all([
        api<{ events: Event[] }>(`/weddings/${weddingId}/events`),
        api<{ expenses: Expense[] }>(`/weddings/${weddingId}/expenses`),
      ]);
      setEvents(ev.events);
      // Backfill paid_amount if missing (older records)
      setExpenses(ex.expenses.map((e) => ({
        ...e,
        paid_amount: e.paid_amount ?? (e.paid ? e.amount : 0),
      })));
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
  const paidTotal = filtered.reduce((s, e) => s + (e.paid_amount || 0), 0);
  const dueTotal = Math.max(0, total - paidTotal);

  const remove = (item: Expense) => {
    Alert.alert("Delete expense?", item.item, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: async () => {
        await api(`/weddings/${weddingId}/expenses/${item.id}`, { method: "DELETE" });
        load();
      }},
    ]);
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
                <Text style={[styles.metricValue, { color: colors.blushText }]}>{formatINR(dueTotal)}</Text>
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
          const paidPct = item.amount > 0 ? Math.min(100, (item.paid_amount / item.amount) * 100) : 0;
          const isFullyPaid = item.paid_amount >= item.amount && item.amount > 0;
          const isPartial = item.paid_amount > 0 && !isFullyPaid;
          return (
            <TouchableOpacity
              onPress={() => { setEditing(item); setShowForm(true); }}
              onLongPress={() => remove(item)}
              style={styles.expenseCard}
              testID={`expense-${item.id}`}
              activeOpacity={0.85}
            >
              <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.expItem, isFullyPaid && { textDecorationLine: "line-through", opacity: 0.55 }]}>{item.item}</Text>
                  <View style={{ flexDirection: "row", gap: 6, marginTop: 4, alignItems: "center", flexWrap: "wrap" }}>
                    <View style={styles.categoryPill}><Text style={styles.categoryText}>{item.category}</Text></View>
                    {event ? <Text style={styles.expEvent}>· {event.name}</Text> : null}
                  </View>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.expAmount}>{formatINR(item.amount)}</Text>
                  {item.paid_amount > 0 ? (
                    <Text style={[styles.expPaidLabel, isFullyPaid ? { color: colors.success } : { color: colors.gold }]}>
                      {isFullyPaid ? "Paid" : `${formatINR(item.paid_amount)} paid`}
                    </Text>
                  ) : null}
                </View>
              </View>

              {item.paid_amount > 0 ? (
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${paidPct}%`, backgroundColor: isFullyPaid ? colors.success : colors.gold }]} />
                </View>
              ) : null}

              <View style={styles.actionsRow}>
                {!isFullyPaid ? (
                  <TouchableOpacity
                    onPress={() => setPayingFor(item)}
                    style={styles.payBtn}
                    testID={`pay-${item.id}`}
                  >
                    <Ionicons name="cash-outline" size={14} color={colors.text} />
                    <Text style={styles.payText}>{isPartial ? "Pay more" : "Add payment"}</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.paidBadge}>
                    <Ionicons name="checkmark-circle" size={14} color={colors.success} />
                    <Text style={[styles.payText, { color: colors.success }]}>Fully paid</Text>
                  </View>
                )}
                <TouchableOpacity onPress={() => { setEditing(item); setShowForm(true); }} style={styles.editIcon} testID={`expense-edit-${item.id}`}>
                  <Ionicons name="pencil" size={15} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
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
        onDelete={editing ? () => { setShowForm(false); remove(editing); } : undefined}
      />

      <PaymentSheet
        expense={payingFor}
        weddingId={weddingId!}
        onClose={() => setPayingFor(null)}
        onSaved={() => { setPayingFor(null); load(); }}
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

function PaymentSheet({ expense, weddingId, onClose, onSaved }: { expense: Expense | null; weddingId: string; onClose: () => void; onSaved: () => void }) {
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { if (expense) setAmount(""); }, [expense]);

  if (!expense) return null;

  const remaining = Math.max(0, expense.amount - (expense.paid_amount || 0));

  const submit = async (overrideAmount?: number) => {
    const add = overrideAmount ?? parseFloat(amount);
    if (isNaN(add) || add <= 0) { Alert.alert("Enter an amount", "How much was paid?"); return; }
    const newPaid = Math.min(expense.amount, (expense.paid_amount || 0) + add);
    setSaving(true);
    try {
      await api(`/weddings/${weddingId}/expenses/${expense.id}`, {
        method: "PUT",
        body: {
          event_id: expense.event_id,
          category: expense.category,
          item: expense.item,
          amount: expense.amount,
          paid_amount: newPaid,
          paid: newPaid >= expense.amount,
          notes: expense.notes || "",
        },
      });
      onSaved();
    } catch (e: any) { Alert.alert("Error", e.message); }
    finally { setSaving(false); }
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity activeOpacity={1} onPress={onClose} style={styles.sheetBackdrop}>
        <TouchableOpacity activeOpacity={1} style={styles.sheet}>
          <View style={styles.sheetHandle} />
          <Text style={styles.sheetTitle}>{expense.item}</Text>
          <Text style={styles.sheetSub}>
            {formatINR(expense.paid_amount)} paid of {formatINR(expense.amount)}
            <Text style={{ color: colors.blushText }}>  ·  {formatINR(remaining)} due</Text>
          </Text>

          <View style={styles.amountInputWrap}>
            <Text style={styles.currency}>₹</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder="0"
              keyboardType="numeric"
              placeholderTextColor={colors.textFaint}
              style={styles.amountInput}
              autoFocus
              testID="payment-amount-input"
            />
          </View>

          <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
            {[remaining * 0.25, remaining * 0.5, remaining].filter((n) => n > 0).map((n, i) => (
              <TouchableOpacity
                key={i}
                onPress={() => setAmount(String(Math.round(n)))}
                style={styles.quickChip}
                testID={`quick-${i}`}
              >
                <Text style={styles.quickChipText}>{i === 2 ? "Full" : `+${formatINR(n)}`}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <TouchableOpacity onPress={() => submit()} disabled={saving} style={styles.recordBtn} testID="record-payment-button">
            <Text style={styles.recordText}>{saving ? "Recording..." : "Record Payment"}</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={onClose}><Text style={styles.sheetCancel}>Close</Text></TouchableOpacity>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

function ExpenseForm({ visible, editing, weddingId, events, defaultEventId, onClose, onSaved, onDelete }: any) {
  const [eventId, setEventId] = useState<string | null>(null);
  const [category, setCategory] = useState("Venue");
  const [item, setItem] = useState("");
  const [amount, setAmount] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible) {
      setEventId(editing?.event_id ?? defaultEventId ?? null);
      setCategory(editing?.category || "Venue");
      setItem(editing?.item || "");
      setAmount(editing ? String(editing.amount) : "");
      setPaidAmount(editing ? String(editing.paid_amount || 0) : "0");
      setNotes(editing?.notes || "");
    }
  }, [visible, editing, defaultEventId]);

  const save = async () => {
    const amt = parseFloat(amount);
    const paid = parseFloat(paidAmount || "0");
    if (!item.trim()) { Alert.alert("Required", "Item name"); return; }
    if (isNaN(amt) || amt < 0) { Alert.alert("Invalid amount"); return; }
    if (isNaN(paid) || paid < 0) { Alert.alert("Invalid paid amount"); return; }
    setSaving(true);
    try {
      const finalPaid = Math.min(paid, amt);
      const body = {
        event_id: eventId,
        category: category.trim() || "Other",
        item: item.trim(),
        amount: amt,
        paid_amount: finalPaid,
        paid: finalPaid >= amt && amt > 0,
        notes: notes.trim(),
      };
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
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14, paddingBottom: 80 }}>
            <Field label="Item" value={item} onChangeText={setItem} placeholder="Banquet booking" testID="expense-item-input" />
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ flex: 1 }}><Field label="Total (₹)" value={amount} onChangeText={setAmount} placeholder="50000" keyboardType="numeric" testID="expense-amount-input" /></View>
              <View style={{ flex: 1 }}><Field label="Paid (₹)" value={paidAmount} onChangeText={setPaidAmount} placeholder="0" keyboardType="numeric" testID="expense-paid-input" /></View>
            </View>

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

            {editing && onDelete ? (
              <TouchableOpacity onPress={onDelete} style={styles.deleteBtn} testID="delete-expense-button">
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
                <Text style={styles.deleteText}>Delete expense</Text>
              </TouchableOpacity>
            ) : null}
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
  metricValue: { fontSize: 18, color: colors.text, fontWeight: "500", marginTop: 6, letterSpacing: -0.3 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.textMuted, fontSize: 13, fontWeight: "500" },
  chipTextActive: { color: "#fff" },
  expenseCard: { backgroundColor: colors.surface, padding: 16, borderRadius: 18, marginBottom: 10, borderWidth: 1, borderColor: colors.border, gap: 10 },
  expItem: { color: colors.text, fontSize: 16, fontWeight: "500" },
  categoryPill: { backgroundColor: colors.surfaceMuted, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  categoryText: { fontSize: 11, color: colors.textMuted, fontWeight: "600" },
  expEvent: { color: colors.textMuted, fontSize: 12 },
  expAmount: { color: colors.text, fontSize: 16, fontWeight: "600", letterSpacing: -0.2 },
  expPaidLabel: { fontSize: 11, fontWeight: "700", letterSpacing: 0.5, marginTop: 2 },
  barTrack: { height: 4, borderRadius: 2, backgroundColor: colors.surfaceMuted, overflow: "hidden" },
  barFill: { height: 4 },
  actionsRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 2 },
  payBtn: { flexDirection: "row", gap: 6, alignItems: "center", paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.surfaceMuted },
  payText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  paidBadge: { flexDirection: "row", gap: 6, alignItems: "center" },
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
  deleteBtn: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 8, padding: 14, marginTop: 18, borderRadius: 14, borderWidth: 1, borderColor: colors.border },
  deleteText: { color: colors.danger, fontSize: 14, fontWeight: "600" },
  sheetBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.bg, padding: 22, paddingBottom: 36, borderTopLeftRadius: 28, borderTopRightRadius: 28, gap: 14 },
  sheetHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: "center", marginBottom: 6 },
  sheetTitle: { fontSize: 22, color: colors.text, fontWeight: "500" },
  sheetSub: { fontSize: 13, color: colors.textMuted },
  amountInputWrap: { flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: 16, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 16, marginTop: 8 },
  currency: { fontSize: 24, color: colors.textMuted, fontWeight: "300", marginRight: 6 },
  amountInput: { flex: 1, height: 62, fontSize: 28, color: colors.text, fontWeight: "500" },
  quickChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border },
  quickChipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  recordBtn: { height: 54, borderRadius: 999, backgroundColor: colors.text, alignItems: "center", justifyContent: "center", marginTop: 4 },
  recordText: { color: "#fff", fontWeight: "600", fontSize: 16 },
  sheetCancel: { textAlign: "center", color: colors.textMuted, fontSize: 14, paddingVertical: 8 },
});
