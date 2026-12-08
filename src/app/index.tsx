import "../../global.css";

import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Reanimated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import ReorderableList, {
  ReorderableListReorderEvent,
  reorderItems,
  useIsActive,
  useReorderableDrag,
} from "react-native-reorderable-list";

type Todo = {
  id: string;
  title: string;
  done: boolean;
};

type TodoList = {
  id: string;
  name: string;
  todos: Todo[];
};

type ConfirmState = {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
};

const FADE_MS = 400;
// Extra pixels to scroll past centering when a task opens for editing.
const EDIT_SCROLL_EXTRA = 60;

// Dips a row's opacity and fades it back in whenever `trigger` changes,
// so a task visibly fades as it moves between the unfinished/finished groups.
// Uses Reanimated (same engine as the drag list) so the two never fight
// over the same native view, which is what left blank slots after a drop.
function FadeRow({
  trigger,
  children,
}: {
  trigger: boolean;
  children: React.ReactNode;
}) {
  const opacity = useSharedValue(1);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    opacity.value = 0.15;
    opacity.value = withTiming(1, { duration: FADE_MS });
  }, [trigger, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Reanimated.View style={style}>{children}</Reanimated.View>;
}

type TaskRowProps = {
  item: Todo;
  isEditing: boolean;
  editText: string;
  onChangeEditText: (text: string) => void;
  onToggle: (id: string) => void;
  onStartEdit: (todo: Todo) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: (id: string) => void;
};

// Each row is its own component because the drag hooks must run inside a list cell.
function TaskRow({
  item,
  isEditing,
  editText,
  onChangeEditText,
  onToggle,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onDelete,
}: TaskRowProps) {
  const drag = useReorderableDrag();
  const isDragging = useIsActive();

  return (
    <FadeRow trigger={item.done}>
      <View
        style={[
          styles.row,
          item.done && styles.rowDone,
          isEditing && styles.rowEditing,
          isDragging && styles.rowDragging,
        ]}
      >
        <View style={styles.rowMain}>
          <Pressable
            onPress={() => onToggle(item.id)}
            hitSlop={8}
            style={[styles.box, item.done && styles.boxDone]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.done }}
          >
            {item.done && (
              <Feather name="check" size={14} color={colors.inkSoft} />
            )}
          </Pressable>
          {isEditing ? (
            <TextInput
              style={[styles.rowInput, styles.flex]}
              value={editText}
              onChangeText={onChangeEditText}
              autoFocus
              multiline
              submitBehavior="blurAndSubmit"
              returnKeyType="done"
              onSubmitEditing={onSaveEdit}
              selectionColor={colors.accent}
            />
          ) : (
            <Pressable
              style={styles.flex}
              onPress={() => onStartEdit(item)}
              onLongPress={drag}
              delayLongPress={100}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${item.title}`}
              accessibilityHint="Long press and drag to reorder"
            >
              <Text style={[styles.rowText, item.done && styles.rowTextDone]}>
                {item.title}
              </Text>
            </Pressable>
          )}
        </View>
        {isEditing ? (
          <View style={styles.rowActions}>
            <Pressable
              onPress={onSaveEdit}
              hitSlop={8}
              style={styles.rowAction}
              accessibilityRole="button"
              accessibilityLabel="Save changes"
            >
              <Feather name="check" size={15} color={colors.ink} />
            </Pressable>
            <Pressable
              onPress={onCancelEdit}
              hitSlop={8}
              style={styles.rowAction}
              accessibilityRole="button"
              accessibilityLabel="Cancel editing"
            >
              <Feather name="x" size={15} color={colors.inkSoft} />
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => onDelete(item.id)}
            hitSlop={8}
            style={({ pressed }) => [
              styles.rowAction,
              pressed && styles.rowActionDanger,
            ]}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${item.title}`}
          >
            <Feather
              name="x"
              size={16}
              color={item.done ? colors.faint : colors.danger}
            />
          </Pressable>
        )}
      </View>
    </FadeRow>
  );
}

// Keeps unfinished tasks above finished ones.
const groupDone = (todos: Todo[]) => [
  ...todos.filter((t) => !t.done),
  ...todos.filter((t) => t.done),
];

const STORAGE_KEY = "todo-app:v1";

const newId = () =>
  Date.now().toString() + Math.random().toString(36).slice(2, 6);

export default function App() {
  const [lists, setLists] = useState<TodoList[]>([
    { id: "default", name: "My tasks", todos: [] },
  ]);
  const [activeId, setActiveId] = useState("default");
  const [text, setText] = useState("");
  const [inputFocused, setInputFocused] = useState(false);

  // inline task editing
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  // inline tab-name editing
  const [renaming, setRenaming] = useState(false);
  const [listName, setListName] = useState("");

  // themed confirm dialog (replaces native Alert)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  // ---- offline persistence (stored on the device) ----
  const [loaded, setLoaded] = useState(false);

  // Load saved lists once when the app opens
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const data = JSON.parse(raw);
          if (Array.isArray(data.lists) && data.lists.length > 0) {
            setLists(data.lists);
            setActiveId(
              data.lists.some((l: TodoList) => l.id === data.activeId)
                ? data.activeId
                : data.lists[0].id,
            );
          }
        }
      } catch (e) {
        console.warn("Could not load saved tasks", e);
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  // Save whenever lists or the open tab change (only after the first load)
  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ lists, activeId }),
    ).catch((e) => console.warn("Could not save tasks", e));
  }, [lists, activeId, loaded]);

  const active = lists.find((l) => l.id === activeId) ?? lists[0];
  const remaining = active.todos.filter((t) => !t.done).length;
  const doneCount = active.todos.length - remaining;

  // Unfinished tasks first, finished tasks always at the bottom
  const sorted = useMemo(() => groupDone(active.todos), [active.todos]);

  // Keep the task being edited visible above the keyboard.
  const listRef = useRef<FlatList<Todo>>(null);
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const editingIndex = editingId
    ? sorted.findIndex((t) => t.id === editingId)
    : -1;

  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      (e) => setKeyboardHeight(e.endCoordinates.height),
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardHeight(0),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    if (editingIndex < 0 || keyboardHeight === 0) return;
    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({
        index: editingIndex,
        viewPosition: 0.5,
        // FlatList subtracts viewOffset, so a negative value scrolls further.
        viewOffset: -EDIT_SCROLL_EXTRA,
        animated: true,
      });
    }, 80);
    return () => clearTimeout(timer);
  }, [editingIndex, keyboardHeight]);

  // ---- task actions (always apply to the active list) ----
  const updateTodos = (fn: (todos: Todo[]) => Todo[]) =>
    setLists((prev) =>
      prev.map((l) => (l.id === active.id ? { ...l, todos: fn(l.todos) } : l)),
    );

  const addTodo = () => {
    const title = text.trim();
    if (!title) return;
    updateTodos((todos) => [{ id: newId(), title, done: false }, ...todos]);
    setText("");
    // New tasks are prepended, so scroll back to the top to reveal it.
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    });
  };

  const toggleTodo = (id: string) => {
    updateTodos((todos) =>
      todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)),
    );
  };

  const deleteTodo = (id: string) => {
    const todo = active.todos.find((t) => t.id === id);
    if (!todo) return;

    setConfirm({
      title: "Delete task?",
      message: `"${todo.title}" will be removed.`,
      confirmLabel: "Delete",
      onConfirm: () => {
        if (editingId === id) setEditingId(null);
        updateTodos((todos) => todos.filter((t) => t.id !== id));
      },
    });
  };

  // Save the dragged order. Re-grouping keeps finished tasks at the bottom
  // even if one is dropped among the unfinished ones.
  // `from`/`to` are indexes in the displayed (grouped) order.
  const reorderTodos = ({ from, to }: ReorderableListReorderEvent) => {
    updateTodos((todos) => groupDone(reorderItems(groupDone(todos), from, to)));
  };

  const startEdit = (todo: Todo) => {
    setEditingId(todo.id);
    setEditText(todo.title);
  };

  const saveEdit = () => {
    const title = editText.trim();
    if (!title || !editingId) return;
    updateTodos((todos) =>
      todos.map((t) => (t.id === editingId ? { ...t, title } : t)),
    );
    setEditingId(null);
  };

  // ---- tab (list) actions ----
  const selectList = (id: string) => {
    setEditingId(null);
    setRenaming(false);
    setActiveId(id);
  };

  // New tab gets a default name: "New tab", "New tab 1", "New tab 2", ...
  const addList = () => {
    const taken = new Set(lists.map((l) => l.name.toLowerCase()));
    let name = "New tab";
    let n = 1;
    while (taken.has(name.toLowerCase())) {
      name = `New tab ${n}`;
      n += 1;
    }
    const list: TodoList = { id: newId(), name, todos: [] };
    setLists((prev) => [...prev, list]);
    selectList(list.id);
    setText("");
  };

  const openRename = (list: TodoList) => {
    selectList(list.id);
    setListName(list.name);
    setRenaming(true);
  };

  const saveRename = () => {
    const name = listName.trim();
    if (!name) return;
    setLists((prev) =>
      prev.map((l) => (l.id === active.id ? { ...l, name } : l)),
    );
    setRenaming(false);
  };

  const closeList = (list: TodoList) => {
    const doClose = () => {
      const idx = lists.findIndex((l) => l.id === list.id);
      const rest = lists.filter((l) => l.id !== list.id);
      setLists(rest);
      if (list.id === active.id) {
        setEditingId(null);
        setRenaming(false);
        setActiveId(rest[Math.min(idx, rest.length - 1)].id);
      }
    };
    if (list.todos.length === 0) return doClose();
    setConfirm({
      title: `Close "${list.name}"?`,
      message: "This list and all its tasks will be removed.",
      confirmLabel: "Close list",
      onConfirm: doClose,
    });
  };

  // Run and dismiss the pending confirmation.
  const runConfirm = () => {
    const action = confirm?.onConfirm;
    setConfirm(null);
    action?.();
  };

  if (!loaded)
    return <View style={{ flex: 1, backgroundColor: colors.strip }} />;

  return (
    <GestureHandlerRootView style={styles.flex}>
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor={colors.strip} />
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Browser-style tab strip */}
          <View style={styles.strip}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.stripScroll}
              contentContainerStyle={styles.stripContent}
              keyboardShouldPersistTaps="handled"
            >
              {lists.map((l, i) => {
                const isActive = l.id === active.id;
                const nextIsActive = lists[i + 1]?.id === active.id;
                const isLast = i === lists.length - 1;
                const left = l.todos.filter((t) => !t.done).length;
                return (
                  <View key={l.id} style={styles.tabWrap}>
                    <Pressable
                      onPress={() => selectList(l.id)}
                      onLongPress={() => openRename(l)}
                      style={({ pressed }) => [
                        styles.tab,
                        isActive && styles.tabActive,
                        !isActive && pressed && styles.tabPressed,
                      ]}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: isActive }}
                    >
                      {isActive && <View style={styles.tabIndicator} />}
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.tabText,
                          isActive && styles.tabTextActive,
                        ]}
                      >
                        {l.name}
                      </Text>
                      {left > 0 && !isActive && (
                        <Text style={styles.tabCount}>{left}</Text>
                      )}
                      {lists.length > 1 && (
                        <Pressable
                          onPress={() => closeList(l)}
                          hitSlop={8}
                          style={({ pressed }) => [
                            styles.closeBtn,
                            pressed && styles.closeBtnPressed,
                          ]}
                          accessibilityRole="button"
                          accessibilityLabel={`Close ${l.name}`}
                        >
                          <Feather
                            name="x"
                            size={13}
                            color={isActive ? colors.inkSoft : colors.faint}
                          />
                        </Pressable>
                      )}
                    </Pressable>
                    {!isActive && !nextIsActive && !isLast && (
                      <View style={styles.divider} />
                    )}
                  </View>
                );
              })}
            </ScrollView>
            <Pressable
              onPress={addList}
              style={({ pressed }) => [
                styles.newTab,
                pressed && styles.newTabPressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="New tab"
            >
              <Feather name="plus" size={18} color={colors.inkSoft} />
            </Pressable>
          </View>

          <View style={styles.container}>
            {/* Active list header */}
            <View style={styles.header}>
              <View style={styles.flex}>
                {renaming ? (
                  <TextInput
                    style={styles.titleInput}
                    value={listName}
                    onChangeText={setListName}
                    autoFocus
                    selectTextOnFocus
                    returnKeyType="done"
                    onSubmitEditing={saveRename}
                    maxLength={24}
                    selectionColor={colors.accent}
                  />
                ) : (
                  <Text style={styles.title} numberOfLines={1}>
                    {active.name}
                  </Text>
                )}
                <Text style={styles.subtitle}>
                  {active.todos.length === 0
                    ? "No task added yet"
                    : remaining === 0
                      ? `All ${doneCount} done. Nice.`
                      : `${remaining} left · ${doneCount} done`}
                </Text>
              </View>
              <View style={styles.headerIcons}>
                {renaming ? (
                  <>
                    <Pressable
                      onPress={saveRename}
                      disabled={!listName.trim()}
                      hitSlop={10}
                      style={[
                        styles.iconBtn,
                        !listName.trim() && styles.btnDisabled,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel="Save name"
                    >
                      <Feather name="check" size={18} color={colors.ink} />
                    </Pressable>
                    <Pressable
                      onPress={() => setRenaming(false)}
                      hitSlop={10}
                      style={styles.iconBtn}
                      accessibilityRole="button"
                      accessibilityLabel="Cancel rename"
                    >
                      <Feather name="x" size={18} color={colors.inkSoft} />
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    onPress={() => openRename(active)}
                    hitSlop={10}
                    style={({ pressed }) => [
                      styles.iconBtn,
                      pressed && styles.iconBtnPressed,
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel="Rename tab"
                  >
                    <Feather name="edit-2" size={16} color={colors.inkSoft} />
                  </Pressable>
                )}
              </View>
            </View>

            {/* Add task */}
            <View style={styles.inputRow}>
              <TextInput
                style={[
                  styles.input,
                  styles.flex,
                  inputFocused && styles.inputFocused,
                ]}
                value={text}
                onChangeText={setText}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                placeholder={`Add to ${active.name}`}
                placeholderTextColor={colors.faint}
                selectionColor={colors.accent}
                returnKeyType="done"
                onSubmitEditing={addTodo}
              />
              <Pressable
                onPress={addTodo}
                disabled={!text.trim()}
                style={({ pressed }) => [
                  styles.addBtn,
                  !text.trim() && styles.addBtnDisabled,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel="Add task"
              >
                <Feather
                  name="plus"
                  size={22}
                  color={text.trim() ? colors.onAccent : colors.faint}
                />
              </Pressable>
            </View>

            {/* Tasks */}
            <ReorderableList
              ref={listRef}
              data={sorted}
              onScrollToIndexFailed={({ index, averageItemLength }) => {
                listRef.current?.scrollToOffset({
                  offset: index * averageItemLength + EDIT_SCROLL_EXTRA,
                  animated: true,
                });
              }}
              keyExtractor={(item) => item.id}
              onReorder={reorderTodos}
              shouldUpdateActiveItem
              cellAnimations={{ opacity: 1, transform: [] }}
              keyboardShouldPersistTaps="handled"
              style={styles.flex}
              contentContainerStyle={[
                styles.list,
                Platform.OS === "android" && {
                  paddingBottom: 16 + keyboardHeight,
                },
              ]}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <View style={styles.emptyIcon}>
                    <Feather
                      name="check-square"
                      size={22}
                      color={colors.faint}
                    />
                  </View>
                  <Text style={styles.emptyTitle}>Nothing here yet</Text>
                  <Text style={styles.emptyText}>
                    Add your first task above.
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <TaskRow
                  item={item}
                  isEditing={editingId === item.id}
                  editText={editText}
                  onChangeEditText={setEditText}
                  onToggle={toggleTodo}
                  onStartEdit={startEdit}
                  onSaveEdit={saveEdit}
                  onCancelEdit={() => setEditingId(null)}
                  onDelete={deleteTodo}
                />
              )}
            />
          </View>
        </KeyboardAvoidingView>

        {/* Themed confirm dialog */}
        <Modal
          visible={confirm !== null}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setConfirm(null)}
        >
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setConfirm(null)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss dialog"
          >
            {/* Inner pressable swallows taps so tapping the card doesn't dismiss */}
            <Pressable style={styles.modalCard} onPress={() => {}}>
              <View style={styles.modalIconWrap}>
                <Feather name="trash-2" size={20} color={colors.danger} />
              </View>
              <Text style={styles.modalTitle}>{confirm?.title}</Text>
              <Text style={styles.modalMessage}>{confirm?.message}</Text>
              <View style={styles.modalActions}>
                <Pressable
                  onPress={() => setConfirm(null)}
                  style={({ pressed }) => [
                    styles.modalBtn,
                    styles.modalCancel,
                    pressed && styles.modalBtnPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={runConfirm}
                  style={({ pressed }) => [
                    styles.modalBtn,
                    styles.modalConfirm,
                    pressed && styles.modalBtnPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={confirm?.confirmLabel ?? "Confirm"}
                >
                  <Text style={styles.modalConfirmText}>
                    {confirm?.confirmLabel}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

// Graphite surfaces + a single highlighter-amber accent.
// Accent is reserved for "doing" things: checking, adding, saving.
const colors = {
  strip: "#0F1115", // tab bar (deepest)
  bg: "#171A20", // page + active tab
  card: "#1F232B", // task rows
  cardDone: "#1A1D23", // finished rows recede
  inputBg: "#0d0c08", // add-task input box
  inputBgFocused: "#0d0c08", // add-task input box while focused
  line: "#2A2F39", // hairline borders
  ink: "#EEF0F3", // primary text
  inkSoft: "#B4BAC5", // secondary text / icons
  faint: "#6B7280", // placeholders, idle icons
  accent: "#F5B83D", // highlighter amber (indicators, focus borders)
  accentBtn: "#E0A83A", // softer amber for the add button fill
  accentSoft: "rgba(245, 184, 61, 0.14)",
  onAccent: "#0d0c08", // dark icon/text on amber
  danger: "#FF6B6B",
  dangerSoft: "rgba(255, 107, 107, 0.14)",
  backdrop: "rgba(0, 0, 0, 0.6)", // modal scrim
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: {
    flex: 1,
    backgroundColor: colors.strip,
    paddingTop: Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0,
  },

  // tab strip
  strip: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: colors.strip,
    paddingTop: 10,
    paddingLeft: 10,
  },
  stripScroll: { flexGrow: 0, flexShrink: 1 },
  stripContent: { alignItems: "flex-end" },
  tabWrap: { flexDirection: "row", alignItems: "flex-end" },
  tab: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minWidth: 112,
    maxWidth: 184,
    height: 34,
    marginBottom: 3,
    paddingLeft: 14,
    paddingRight: 8,
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  tabPressed: { backgroundColor: colors.card },
  tabActive: {
    height: 42,
    marginBottom: 0,
    backgroundColor: colors.bg,
  },
  tabIndicator: {
    position: "absolute",
    top: 0,
    left: 14,
    right: 14,
    height: 2,
    backgroundColor: colors.accent,
  },
  tabText: {
    flexShrink: 1,
    flexGrow: 1,
    fontSize: 13,
    fontWeight: "500",
    color: colors.faint,
  },
  tabTextActive: { color: colors.ink, fontWeight: "600" },
  tabCount: {
    fontSize: 11,
    fontWeight: "600",
    color: colors.faint,
    fontVariant: ["tabular-nums"],
  },
  divider: {
    width: 1,
    height: 14,
    backgroundColor: colors.line,
    marginBottom: 13,
  },
  closeBtn: {
    width: 20,
    height: 20,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  closeBtnPressed: { backgroundColor: colors.line },
  newTab: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginLeft: 4,
    marginRight: 10,
    marginBottom: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  newTabPressed: { backgroundColor: colors.card },

  // page
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    backgroundColor: colors.bg,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginTop: 18,
  },
  title: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: "600",
    letterSpacing: -0.6,
    color: colors.ink,
  },
  titleInput: {
    height: 36,
    padding: 0,
    fontSize: 30,
    fontWeight: "600",
    letterSpacing: -0.6,
    color: colors.ink,
    borderBottomWidth: 2,
    borderBottomColor: colors.accent,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSoft,
    marginTop: 6,
    fontVariant: ["tabular-nums"],
  },
  headerIcons: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingTop: 2,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnPressed: { backgroundColor: colors.line },

  inputRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 20,
    paddingBottom: 16,
  },
  input: {
    height: 50,
    backgroundColor: colors.inputBg,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 16,
    fontSize: 16,
    color: colors.ink,
  },
  inputFocused: {
    backgroundColor: colors.inputBgFocused,
    borderColor: colors.accent,
  },
  addBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.accentBtn,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnDisabled: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  btnDisabled: { opacity: 0.4 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },

  // tasks
  list: { paddingBottom: 16, flexGrow: 1 },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.line,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 16,
    marginBottom: 8,
  },
  rowDone: {
    backgroundColor: colors.cardDone,
    borderColor: colors.cardDone,
  },
  rowEditing: { borderColor: colors.accent },
  rowDragging: {
    borderColor: colors.accent,
    backgroundColor: colors.card,
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  rowActions: { flexDirection: "row", gap: 6 },
  rowAction: {
    width: 32,
    height: 32,
    marginTop: -5,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  rowActionDanger: { backgroundColor: colors.dangerSoft },
  box: {
    width: 22,
    height: 22,
    borderRadius: 0,
    borderWidth: 1.5,
    borderColor: colors.faint,
    alignItems: "center",
    justifyContent: "center",
  },
  boxDone: {
    backgroundColor: colors.line,
    borderColor: colors.line,
  },
  rowText: { fontSize: 16, lineHeight: 22, color: colors.ink },
  rowInput: {
    minHeight: 22,
    padding: 0,
    paddingTop: 0,
    paddingBottom: 0,
    textAlignVertical: "top",
    lineHeight: 22,
    fontSize: 16,
    color: colors.ink,
  },
  // No line-through — done tasks just recede in color.
  rowTextDone: {
    color: colors.faint,
  },

  empty: {
    alignItems: "center",
    marginTop: 56,
    gap: 6,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: 8,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: colors.inkSoft },
  emptyText: { fontSize: 14, lineHeight: 20, color: colors.faint },

  // themed confirm dialog
  modalBackdrop: {
    flex: 1,
    backgroundColor: colors.backdrop,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  modalCard: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: colors.bg,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 20,
  },
  modalIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: colors.dangerSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "600",
    letterSpacing: -0.3,
    color: colors.ink,
  },
  modalMessage: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkSoft,
    marginTop: 6,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 22,
  },
  modalBtn: {
    minWidth: 92,
    height: 42,
    borderRadius: 8,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBtnPressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  modalCancel: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
  },
  modalCancelText: { fontSize: 15, fontWeight: "600", color: colors.inkSoft },
  modalConfirm: { backgroundColor: colors.danger },
  modalConfirmText: { fontSize: 15, fontWeight: "600", color: colors.onAccent },
});
