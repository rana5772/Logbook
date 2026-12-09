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
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Reanimated, {
  interpolateColor,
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
  createdAt: number; // epoch ms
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
const EDIT_SCROLL_EXTRA = 60;

// Colors used for Feather icons, StatusBar, selection/placeholder props,
// and Reanimated interpolations (which can't read Tailwind classes).
const colors = {
  strip: "#0F1115",
  bg: "#171A20",
  card: "#1F232B",
  cardDone: "#1A1D23",
  inputBg: "#0d0c08",
  inputBgFocused: "#0d0c08",
  line: "#2A2F39",
  ink: "#EEF0F3",
  inkSoft: "#B4BAC5",
  faint: "#6B7280",
  accent: "#F5B83D",
  accentBtn: "#E0A83A",
  accentSoft: "rgba(245, 184, 61, 0.14)",
  onAccent: "#0d0c08",
  danger: "#FF6B6B",
  dangerSoft: "rgba(255, 107, 107, 0.14)",
  backdrop: "rgba(0, 0, 0, 0.6)",
};

// Small style objects for things Tailwind can't express cleanly
// (native shadow offsets, Reanimated-driven views, etc.)
const shadowStyles = StyleSheet.create({
  dragging: {
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
});

function formatDate(ts: number) {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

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

  // Drive border color on the UI thread so drag/edit outlines update
  // instantly without waiting for a JS re-render.
  // 0 = default (line / cardDone), 1 = accent (editing or dragging)
  const borderProgress = useSharedValue(0);
  const target = isDragging || isEditing ? 1 : 0;

  useEffect(() => {
    borderProgress.value = withTiming(target, { duration: 150 });
  }, [target, borderProgress]);

  const animatedBorder = useAnimatedStyle(() => ({
    borderColor: interpolateColor(
      borderProgress.value,
      [0, 1],
      [item.done ? colors.cardDone : colors.line, colors.accent],
    ),
  }));

  return (
    <FadeRow trigger={item.done}>
      <Reanimated.View
        className={[
          "flex-row items-start gap-3 rounded-lg border pl-3.5 pr-2 py-4 mb-2",
          item.done ? "bg-cardDone" : "bg-card",
        ].join(" ")}
        style={[animatedBorder, isDragging ? shadowStyles.dragging : undefined]}
      >
        <View className="flex-1 flex-row items-start gap-3">
          <Pressable
            onPress={() => onToggle(item.id)}
            hitSlop={8}
            className={[
              "w-[22px] h-[22px] border-[1.5px] items-center justify-center",
              item.done ? "bg-line border-line" : "border-faint",
            ].join(" ")}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.done }}
          >
            {item.done && (
              <Feather name="check" size={14} color={colors.inkSoft} />
            )}
          </Pressable>
          {isEditing ? (
            <TextInput
              className="flex-1 min-h-[22px] p-0 text-base leading-[22px] text-ink"
              value={editText}
              onChangeText={onChangeEditText}
              autoFocus
              multiline
              submitBehavior="blurAndSubmit"
              returnKeyType="done"
              maxLength={200}
              onSubmitEditing={onSaveEdit}
              selectionColor={colors.accent}
              style={{
                textAlignVertical: "top",
                paddingTop: 0,
                paddingBottom: 0,
              }}
            />
          ) : (
            <Pressable
              className="flex-1"
              onPress={() => onStartEdit(item)}
              onLongPress={drag}
              delayLongPress={100}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${item.title}`}
              accessibilityHint="Long press and drag to reorder"
            >
              <Text
                className={[
                  "text-base leading-[22px]",
                  item.done ? "text-faint" : "text-ink",
                ].join(" ")}
              >
                {item.title}
              </Text>
            </Pressable>
          )}
        </View>
        <View className="flex-row items-start gap-1.5">
          <Text
            className={[
              "text-[11px] px-1.5 py-0.5 rounded border",
              item.done
                ? "text-faint/70 border-line/50"
                : "text-faint border-line",
            ].join(" ")}
          >
            {formatDate(item.createdAt)}
          </Text>
          {isEditing ? (
            <>
              <Pressable
                onPress={onSaveEdit}
                hitSlop={8}
                className="w-8 h-[22px] rounded-[5px] items-center justify-center"
                accessibilityRole="button"
                accessibilityLabel="Save changes"
              >
                <Feather name="check" size={15} color={colors.ink} />
              </Pressable>
              <Pressable
                onPress={onCancelEdit}
                hitSlop={8}
                className="w-8 h-[22px] rounded-[5px] items-center justify-center"
                accessibilityRole="button"
                accessibilityLabel="Cancel editing"
              >
                <Feather name="x" size={15} color={colors.inkSoft} />
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={() => onDelete(item.id)}
              hitSlop={8}
              className="w-8 h-[22px] rounded-[5px] items-center justify-center"
              style={({ pressed }) =>
                pressed ? { backgroundColor: colors.dangerSoft } : undefined
              }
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
      </Reanimated.View>
    </FadeRow>
  );
}

type TabItemProps = {
  list: TodoList;
  isActive: boolean;
  nextIsActive: boolean;
  isLast: boolean;
  canClose: boolean;
  onSelect: (id: string) => void;
  onClose: (list: TodoList) => void;
};

function TabItem({
  list: l,
  isActive,
  nextIsActive,
  isLast,
  canClose,
  onSelect,
  onClose,
}: TabItemProps) {
  const drag = useReorderableDrag();
  const left = l.todos.filter((t) => !t.done).length;

  return (
    <View className="flex-row items-end">
      <Pressable
        onPress={() => onSelect(l.id)}
        onLongPress={drag}
        delayLongPress={150}
        className={[
          "flex-row items-center gap-2 min-w-[112px] max-w-[184px] pl-3.5 pr-2",
          isActive ? "h-[42px] mb-0 bg-bg" : "h-[34px] mb-[3px]",
        ].join(" ")}
        style={({ pressed }) =>
          !isActive && pressed ? { backgroundColor: colors.card } : undefined
        }
        accessibilityRole="tab"
        accessibilityState={{ selected: isActive }}
        accessibilityHint="Long press and drag to reorder"
      >
        {isActive && (
          <View className="absolute top-0 left-0 right-0 h-0.5 bg-accent" />
        )}
        <Text
          numberOfLines={1}
          className={[
            "flex-shrink flex-grow text-[13px]",
            isActive ? "text-ink font-semibold" : "text-faint font-medium",
          ].join(" ")}
        >
          {l.name}
        </Text>
        {left > 0 && !isActive && (
          <Text className="text-[11px] font-semibold text-faint">{left}</Text>
        )}
        {canClose && (
          <Pressable
            onPress={() => onClose(l)}
            hitSlop={8}
            className="w-5 h-5 rounded-[5px] items-center justify-center"
            style={({ pressed }) =>
              pressed ? { backgroundColor: colors.line } : undefined
            }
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
        <View className="w-px h-3.5 bg-line mb-[13px]" />
      )}
    </View>
  );
}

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

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  const [renaming, setRenaming] = useState(false);
  const [listName, setListName] = useState("");

  const [confirm, setConfirm] = useState<ConfirmState | null>(null);

  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const data = JSON.parse(raw);
          if (Array.isArray(data.lists) && data.lists.length > 0) {
            const migrated: TodoList[] = data.lists.map((l: TodoList) => ({
              ...l,
              todos: l.todos.map((t: Todo) => ({
                ...t,
                createdAt:
                  typeof t.createdAt === "number" ? t.createdAt : Date.now(),
              })),
            }));
            setLists(migrated);
            setActiveId(
              migrated.some((l) => l.id === data.activeId)
                ? data.activeId
                : migrated[0].id,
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

  const sorted = useMemo(() => groupDone(active.todos), [active.todos]);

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
        viewOffset: -EDIT_SCROLL_EXTRA,
        animated: true,
      });
    }, 80);
    return () => clearTimeout(timer);
  }, [editingIndex, keyboardHeight]);

  const updateTodos = (fn: (todos: Todo[]) => Todo[]) =>
    setLists((prev) =>
      prev.map((l) => (l.id === active.id ? { ...l, todos: fn(l.todos) } : l)),
    );

  const addTodo = () => {
    const title = text.trim();
    if (!title) return;
    updateTodos((todos) => [
      { id: newId(), title, done: false, createdAt: Date.now() },
      ...todos,
    ]);
    setText("");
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

  const reorderTodos = ({ from, to }: ReorderableListReorderEvent) => {
    updateTodos((todos) => groupDone(reorderItems(groupDone(todos), from, to)));
  };

  const reorderLists = ({ from, to }: ReorderableListReorderEvent) => {
    setLists((prev) => reorderItems(prev, from, to));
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

  const selectList = (id: string) => {
    setEditingId(null);
    setRenaming(false);
    setActiveId(id);
  };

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

  const runConfirm = () => {
    const action = confirm?.onConfirm;
    setConfirm(null);
    action?.();
  };

  if (!loaded) {
    return <View className="flex-1 bg-strip" />;
  }

  return (
    <GestureHandlerRootView className="flex-1">
      <SafeAreaView
        className="flex-1 bg-strip"
        style={{
          paddingTop:
            Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0,
        }}
      >
        <StatusBar barStyle="light-content" backgroundColor={colors.strip} />
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {/* Tab strip — horizontally reorderable */}
          <View className="flex-row items-end bg-strip pt-2.5 pl-2.5">
            <ReorderableList
              horizontal
              data={lists}
              keyExtractor={(l) => l.id}
              onReorder={reorderLists}
              shouldUpdateActiveItem
              cellAnimations={{ opacity: 1, transform: [] }}
              showsHorizontalScrollIndicator={false}
              style={{ flexGrow: 0, flexShrink: 1 }}
              contentContainerStyle={{ alignItems: "flex-end" }}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item, index }) => (
                <TabItem
                  list={item}
                  isActive={item.id === active.id}
                  nextIsActive={lists[index + 1]?.id === active.id}
                  isLast={index === lists.length - 1}
                  canClose={lists.length > 1}
                  onSelect={selectList}
                  onClose={closeList}
                />
              )}
            />
            <Pressable
              onPress={addList}
              className="w-8 h-8 rounded-2xl ml-1 mr-2.5 mb-1 items-center justify-center"
              style={({ pressed }) =>
                pressed ? { backgroundColor: colors.card } : undefined
              }
              accessibilityRole="button"
              accessibilityLabel="New tab"
            >
              <Feather name="plus" size={18} color={colors.inkSoft} />
            </Pressable>
          </View>

          <View className="flex-1 px-5 pt-2 bg-bg">
            {/* Header */}
            <View className="flex-row items-start gap-3 mt-[18px]">
              <View className="flex-1">
                {renaming ? (
                  <TextInput
                    className="p-0 text-[30px] leading-9 font-semibold text-ink border-b-2 border-accent"
                    style={{
                      height: 40, // fixed height — same as Text below
                      letterSpacing: -0.6,
                      paddingTop: 0,
                      paddingBottom: 0,
                      textAlignVertical: "center",
                      includeFontPadding: false,
                    }}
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
                  <Text
                    className="text-[30px] font-semibold text-ink border-b-2 border-transparent"
                    style={{
                      height: 40, // fixed height — same as TextInput above
                      letterSpacing: -0.6,
                      includeFontPadding: false,
                      textAlignVertical: "center",
                    }}
                    numberOfLines={1}
                  >
                    {active.name}
                  </Text>
                )}
                <Text className="text-sm leading-5 text-inkSoft mt-1.5">
                  {active.todos.length === 0
                    ? "No task added yet"
                    : remaining === 0
                      ? `All ${doneCount} done. Nice.`
                      : `${remaining} left · ${doneCount} done`}
                </Text>
              </View>
              <View className="flex-row items-center gap-2 pt-0.5">
                {renaming ? (
                  <>
                    <Pressable
                      onPress={saveRename}
                      disabled={!listName.trim()}
                      hitSlop={10}
                      className={[
                        "w-9 h-9 rounded-lg bg-card border border-line items-center justify-center",
                        !listName.trim() && "opacity-40",
                      ]
                        .filter(Boolean)
                        .join(" ")}
                      accessibilityRole="button"
                      accessibilityLabel="Save name"
                    >
                      <Feather name="check" size={18} color={colors.ink} />
                    </Pressable>
                    <Pressable
                      onPress={() => setRenaming(false)}
                      hitSlop={10}
                      className="w-9 h-9 rounded-lg bg-card border border-line items-center justify-center"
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
                    className="w-9 h-9 rounded-lg bg-card border border-line items-center justify-center"
                    style={({ pressed }) =>
                      pressed ? { backgroundColor: colors.line } : undefined
                    }
                    accessibilityRole="button"
                    accessibilityLabel="Rename tab"
                  >
                    <Feather name="edit-2" size={16} color={colors.inkSoft} />
                  </Pressable>
                )}
              </View>
            </View>

            {/* Add task */}
            <View className="flex-row gap-2.5 mt-5 pb-4">
              <TextInput
                className={[
                  "flex-1 min-h-[50px] max-h-[140px] bg-inputBg rounded-lg border px-4 text-base text-ink",
                  inputFocused ? "border-accent" : "border-line",
                ].join(" ")}
                value={text}
                onChangeText={setText}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                placeholder={`Add to ${active.name}`}
                placeholderTextColor={colors.faint}
                selectionColor={colors.accent}
                multiline
                returnKeyType="default"
                maxLength={200}
                style={{
                  textAlignVertical: "top",
                  paddingTop: 14,
                  paddingBottom: 14,
                }}
              />
              <Pressable
                onPress={addTodo}
                disabled={!text.trim()}
                className={[
                  "self-start w-[50px] h-[50px] rounded-full items-center justify-center",
                  text.trim() ? "bg-accentBtn" : "bg-card border border-line",
                ].join(" ")}
                style={({ pressed }) =>
                  pressed
                    ? { opacity: 0.85, transform: [{ scale: 0.97 }] }
                    : undefined
                }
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

            {/* Tasks — ReorderableList is a third-party component.
                Do NOT pass className/contentContainerClassName here;
                it crashes the NativeWind interop layer. */}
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
              style={{ flex: 1 }}
              contentContainerStyle={[
                { paddingBottom: 16, flexGrow: 1 },
                Platform.OS === "android" && {
                  paddingBottom: 16 + keyboardHeight,
                },
              ]}
              ListEmptyComponent={
                <View className="items-center mt-14 gap-1.5">
                  <View className="w-12 h-12 rounded-lg bg-card border border-line items-center justify-center mb-2">
                    <Feather
                      name="check-square"
                      size={22}
                      color={colors.faint}
                    />
                  </View>
                  <Text className="text-[15px] font-semibold text-inkSoft">
                    Nothing here yet
                  </Text>
                  <Text className="text-sm leading-5 text-faint">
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

        {/* Confirm dialog */}
        <Modal
          visible={confirm !== null}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setConfirm(null)}
        >
          <Pressable
            className="flex-1 bg-backdrop items-center justify-center px-8"
            onPress={() => setConfirm(null)}
            accessibilityRole="button"
            accessibilityLabel="Dismiss dialog"
          >
            <Pressable
              className="w-full max-w-[340px] bg-bg rounded-md border border-line p-5"
              onPress={() => {}}
            >
              <View className="w-10 h-10 rounded-lg bg-dangerSoft items-center justify-center mb-3.5">
                <Feather name="trash-2" size={20} color={colors.danger} />
              </View>
              <Text
                className="text-lg font-semibold text-ink"
                style={{ letterSpacing: -0.3 }}
              >
                {confirm?.title}
              </Text>
              <Text className="text-sm leading-5 text-inkSoft mt-1.5">
                {confirm?.message}
              </Text>
              <View className="flex-row justify-end gap-2.5 mt-[22px]">
                <Pressable
                  onPress={() => setConfirm(null)}
                  className="min-w-[92px] h-[42px] rounded-lg px-4 items-center justify-center bg-card border border-line"
                  style={({ pressed }) =>
                    pressed
                      ? { opacity: 0.85, transform: [{ scale: 0.97 }] }
                      : undefined
                  }
                  accessibilityRole="button"
                  accessibilityLabel="Cancel"
                >
                  <Text className="text-[15px] font-semibold text-inkSoft">
                    Cancel
                  </Text>
                </Pressable>
                <Pressable
                  onPress={runConfirm}
                  className="min-w-[92px] h-[42px] rounded-lg px-4 items-center justify-center bg-danger"
                  style={({ pressed }) =>
                    pressed
                      ? { opacity: 0.85, transform: [{ scale: 0.97 }] }
                      : undefined
                  }
                  accessibilityRole="button"
                  accessibilityLabel={confirm?.confirmLabel ?? "Confirm"}
                >
                  <Text className="text-[15px] font-semibold text-onAccent">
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
