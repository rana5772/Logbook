import "../../global.css";

import { Feather, Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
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
  Easing,
  FadeInDown,
  FadeOutDown,
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import ReorderableList, {
  ReorderableListReorderEvent,
  reorderItems,
  useIsActive,
  useReorderableDrag,
} from "react-native-reorderable-list";
import ThemePickerModal from "../features/todo/ThemePickerModal";
import { useTheme } from "../theme/ThemeProvider";

type Todo = {
  id: string;
  title: string;
  done: boolean;
  starred?: boolean;
  createdAt: number;
  notificationId?: string;
  reminderNextDate?: number;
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

type ReminderState = {
  todoId: string;
  todoTitle: string;
} | null;

type UndoState = {
  list: TodoList;
  index: number;
} | null;

const FADE_MS = 400;
const UNDO_MS = 5000;

// Smooth slide when a row changes position (star, tick, un-star, un-tick, reorder)
const ROW_LAYOUT_TRANSITION = LinearTransition.duration(320).easing(
  Easing.out(Easing.cubic),
);
const EDIT_SCROLL_EXTRA = 60;
const SECONDS_PER_DAY = 24 * 60 * 60;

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

function formatFullDate(ts: number) {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function FadeRow({
  trigger,
  children,
}: {
  trigger: string | boolean;
  children: React.ReactNode;
}) {
  const opacity = useSharedValue(1);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    opacity.value = 0.4;
    opacity.value = withTiming(1, {
      duration: FADE_MS,
      easing: Easing.out(Easing.quad),
    });
  }, [trigger, opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Reanimated.View style={style}>{children}</Reanimated.View>;
}

// ---------- Reminder Modal ----------

function ReminderModal({
  visible,
  todoTitle,
  daysText,
  onChangeDays,
  onSave,
  onClear,
  onCancel,
  hasReminder,
  nextDate,
  createdAt,
}: {
  visible: boolean;
  todoTitle: string;
  daysText: string;
  onChangeDays: (t: string) => void;
  onSave: () => void;
  onClear: () => void;
  onCancel: () => void;
  hasReminder: boolean;
  nextDate?: number;
  createdAt?: number;
}) {
  const { raw: colors } = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <Pressable
        className="flex-1 bg-backdrop items-center justify-center px-8"
        onPress={onCancel}
        accessibilityRole="button"
        accessibilityLabel="Dismiss reminder dialog"
      >
        <Pressable
          className="w-full max-w-[380px] bg-bg rounded-md border border-line p-5"
          onPress={() => {}}
        >
          <View className="flex-row items-center gap-3">
            <View className="w-10 h-10 rounded-lg bg-accentSoft items-center justify-center">
              <Feather name="bell" size={20} color={colors.accent} />
            </View>
            <Text
              className="flex-1 text-lg font-semibold text-ink"
              style={{ letterSpacing: -0.3 }}
            >
              Set reminder
            </Text>
          </View>
          <Text
            className="text-sm leading-5 text-inkSoft mt-3"
            numberOfLines={2}
          >
            Remind me about "{todoTitle}" every …
          </Text>
          {typeof createdAt === "number" ? (
            <View className="flex-row items-center gap-1.5 mt-2">
              <Feather name="calendar" size={12} color={colors.faint} />
              <Text className="text-[12px] text-faint">
                Created on {formatFullDate(createdAt)}
              </Text>
            </View>
          ) : null}
          {nextDate ? (
            <View className="flex-row items-center gap-1.5 mt-2">
              <Feather name="clock" size={12} color={colors.accent} />
              <Text className="text-[12px] text-accent">
                Next reminder: {formatFullDate(nextDate)}
              </Text>
            </View>
          ) : null}
          <View className="flex-row items-center gap-2 mt-4">
            <TextInput
              className="w-[70px] h-[44px] bg-inputBg rounded-lg border border-line px-3 text-base text-ink text-center"
              value={daysText}
              onChangeText={onChangeDays}
              keyboardType="number-pad"
              placeholder=""
              placeholderTextColor={colors.faint}
              selectionColor={colors.accent}
              maxLength={3}
            />
            <Text className="text-sm text-inkSoft">days</Text>
          </View>
          <View className="flex-row justify-end gap-2.5 mt-[22px]">
            {hasReminder && (
              <Pressable
                onPress={onClear}
                className="min-w-[92px] h-[42px] rounded-sm px-4 items-center justify-center bg-card border border-line"
                style={({ pressed }) =>
                  pressed ? { opacity: 0.85 } : undefined
                }
                accessibilityRole="button"
                accessibilityLabel="Remove reminder"
              >
                <Text className="text-[15px] font-semibold text-danger">
                  Remove
                </Text>
              </Pressable>
            )}
            <Pressable
              onPress={onCancel}
              className="min-w-[92px] h-[42px] rounded-sm px-4 items-center justify-center bg-card border border-line"
              style={({ pressed }) => (pressed ? { opacity: 0.85 } : undefined)}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text className="text-[15px] font-semibold text-inkSoft">
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={onSave}
              className="min-w-[92px] h-[42px] rounded-sm px-4 items-center justify-center bg-card border border-line"
              style={({ pressed }) =>
                pressed
                  ? { opacity: 0.85, transform: [{ scale: 0.97 }] }
                  : undefined
              }
              accessibilityRole="button"
              accessibilityLabel="Save reminder"
            >
              <Text className="text-[15px] font-semibold text-accent">
                Save
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ---------- Star Button ----------

function StarButton({
  starred,
  label,
  onPress,
  activeColor,
  idleColor,
}: {
  starred: boolean;
  label: string;
  onPress: () => void;
  activeColor: string;
  idleColor: string;
}) {
  const scale = useSharedValue(1);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (starred) {
      // pop + settle
      scale.value = withSequence(
        withTiming(1.45, { duration: 120 }),
        withSpring(1, { damping: 7, stiffness: 220 }),
      );
    } else {
      // quick shrink + return
      scale.value = withSequence(
        withTiming(0.75, { duration: 90 }),
        withTiming(1, { duration: 140 }),
      );
    }
  }, [starred, scale]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      className="w-6 h-[22px] items-center justify-center"
      accessibilityRole="button"
      accessibilityState={{ selected: starred }}
      accessibilityLabel={label}
    >
      <Reanimated.View style={style}>
        <Ionicons
          name={starred ? "star" : "star-outline"}
          size={16}
          color={starred ? activeColor : idleColor}
        />
      </Reanimated.View>
    </Pressable>
  );
}

// ---------- Task Row ----------

type TaskRowProps = {
  item: Todo;
  isEditing: boolean;
  editText: string;
  onChangeEditText: (text: string) => void;
  onToggle: (id: string) => void;
  onToggleStar: (id: string) => void;
  onStartEdit: (todo: Todo) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: (id: string) => void;
  onPressDate: (todo: Todo) => void;
};

function TaskRow({
  item,
  isEditing,
  editText,
  onChangeEditText,
  onToggle,
  onToggleStar,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onDelete,
  onPressDate,
}: TaskRowProps) {
  const { raw: colors } = useTheme();
  const drag = useReorderableDrag();
  const isDragging = useIsActive();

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
    <FadeRow trigger={`${item.done}|${!!item.starred}|${item.title}`}>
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
              submitBehavior="newline"
              maxLength={200}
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
                {item.title.includes("\n") ? (
                  <>
                    <Text
                      style={{
                        fontWeight: "600",
                        fontSize: 16,
                        lineHeight: 25,
                      }}
                    >
                      {item.title.split("\n")[0]}
                    </Text>
                    {"\n" + item.title.split("\n").slice(1).join("\n")}
                  </>
                ) : (
                  item.title
                )}
              </Text>
            </Pressable>
          )}
        </View>
        <View className="flex-row items-start gap-1.5">
          {!item.done && (
            <StarButton
              starred={!!item.starred}
              label={
                item.starred ? `Unstar ${item.title}` : `Star ${item.title}`
              }
              onPress={() => onToggleStar(item.id)}
              activeColor={colors.accent}
              idleColor={colors.faint}
            />
          )}
          {!item.done ? (
            <Pressable
              onPress={() => onPressDate(item)}
              hitSlop={6}
              className={[
                "flex-row items-center justify-center h-[20px] min-w-[46px] px-1.5 rounded border",
                item.notificationId ? "border-accentBtn" : "border-line",
              ].join(" ")}
              accessibilityRole="button"
              accessibilityLabel={`Set reminder for ${item.title}`}
            >
              {item.notificationId ? (
                <Feather name="bell" size={11} color={colors.accentBtn} />
              ) : (
                <Text className="text-[11px] leading-[14px] text-faint">
                  {formatDate(item.createdAt)}
                </Text>
              )}
            </Pressable>
          ) : (
            <Text className="text-[11px] px-1.5 py-0.5 rounded border text-line border-line">
              {formatDate(item.createdAt)}
            </Text>
          )}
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
              className="w-5 h-[22px] rounded-[5px] items-center justify-center"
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

// ---------- Tab Item ----------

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
  const { raw: colors } = useTheme();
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

// ---------- App ----------

// Display order: starred (not done) → normal (not done) → done.
// Each group keeps the relative order of the stored array, so un-starring or
// un-ticking a task returns it to its original position.
const groupTodos = (todos: Todo[]) => [
  ...todos.filter((t) => !t.done && t.starred),
  ...todos.filter((t) => !t.done && !t.starred),
  ...todos.filter((t) => t.done),
];

const STORAGE_KEY = "todo-app:v1";
const newId = () =>
  Date.now().toString() + Math.random().toString(36).slice(2, 6);

export default function App() {
  const { raw: colors } = useTheme();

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

  const [reminder, setReminder] = useState<ReminderState>(null);
  const [reminderDays, setReminderDays] = useState("");

  const [themePickerOpen, setThemePickerOpen] = useState(false);

  const [loaded, setLoaded] = useState(false);

  // ---------- Undo close tab ----------
  const [undo, setUndo] = useState<UndoState>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissUndo = () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = null;
    setUndo(null);
  };

  const showUndo = (state: NonNullable<UndoState>) => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndo(state);
    undoTimer.current = setTimeout(() => {
      undoTimer.current = null;
      setUndo(null);
    }, UNDO_MS);
  };

  useEffect(() => {
    return () => {
      if (undoTimer.current) clearTimeout(undoTimer.current);
    };
  }, []);

  // Request notification permissions once on mount
  useEffect(() => {
    (async () => {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status !== "granted") {
        console.warn("Notification permission not granted");
      }
    })();
  }, []);

  // Load persisted data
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
                notificationId: t.notificationId,
                reminderNextDate: t.reminderNextDate,
                starred: !!t.starred,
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

  // Persist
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

  const sorted = useMemo(() => groupTodos(active.todos), [active.todos]);

  const listRef = useRef<FlatList<Todo>>(null);
  const tabsRef = useRef<FlatList<TodoList>>(null);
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

    const goTop = (animated: boolean) =>
      listRef.current?.scrollToOffset({ offset: 0, animated });

    const goCenter = () =>
      listRef.current?.scrollToIndex({
        index: editingIndex,
        viewPosition: 0.5,
        viewOffset: -EDIT_SCROLL_EXTRA,
        animated: true,
      });

    const timers: ReturnType<typeof setTimeout>[] = [];

    if (editingIndex <= 1) {
      // First pass, then again after the keyboard/OS auto-scroll has settled
      timers.push(setTimeout(() => goTop(true), 80));
      timers.push(setTimeout(() => goTop(true), 350));
    } else {
      timers.push(setTimeout(goCenter, 80));
    }

    return () => timers.forEach(clearTimeout);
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

  const cancelReminder = async (todo: Todo) => {
    if (todo.notificationId) {
      try {
        await Notifications.cancelScheduledNotificationAsync(
          todo.notificationId,
        );
      } catch (e) {
        console.warn("Could not cancel reminder", e);
      }
    }
  };

  const toggleTodo = async (id: string) => {
    const todo = active.todos.find((t) => t.id === id);
    if (!todo) return;

    const nextDone = !todo.done;
    if (nextDone) {
      await cancelReminder(todo);
      updateTodos((todos) =>
        todos.map((t) =>
          t.id === id
            ? {
                ...t,
                done: true,
                notificationId: undefined,
                reminderNextDate: undefined,
              }
            : t,
        ),
      );
    } else {
      updateTodos((todos) =>
        todos.map((t) => (t.id === id ? { ...t, done: false } : t)),
      );
    }
  };

  const toggleStar = (id: string) => {
    updateTodos((todos) =>
      todos.map((t) => (t.id === id ? { ...t, starred: !t.starred } : t)),
    );
  };

  const deleteTodo = (id: string) => {
    const todo = active.todos.find((t) => t.id === id);
    if (!todo) return;

    setConfirm({
      title: "Delete task?",
      message: `"${todo.title}" will be removed.`,
      confirmLabel: "Delete",
      onConfirm: async () => {
        if (editingId === id) setEditingId(null);
        await cancelReminder(todo);
        updateTodos((todos) => todos.filter((t) => t.id !== id));
      },
    });
  };

  const reorderTodos = ({ from, to }: ReorderableListReorderEvent) => {
    updateTodos((todos) => {
      const view = groupTodos(todos);
      const moved = view[from];
      const target = view[to];
      if (!moved || !target || moved.id === target.id) return todos;

      // Move only the dragged item inside the stored array, so every other
      // task keeps its original place (and starred/done items can still
      // return to it later).
      const without = todos.filter((t) => t.id !== moved.id);
      const targetIdx = without.findIndex((t) => t.id === target.id);
      without.splice(to > from ? targetIdx + 1 : targetIdx, 0, moved);
      return without;
    });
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

    requestAnimationFrame(() => {
      tabsRef.current?.scrollToEnd({ animated: true });
    });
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
      showUndo({ list, index: idx });
    };
    if (list.todos.length === 0) return doClose();
    setConfirm({
      title: `Close "${list.name}"?`,
      message: "This list and all its tasks will be removed.",
      confirmLabel: "Close list",
      onConfirm: doClose,
    });
  };

  const undoClose = () => {
    if (!undo) return;
    const { list, index } = undo;
    setLists((prev) => {
      const next = [...prev];
      next.splice(Math.min(index, next.length), 0, list);
      return next;
    });
    selectList(list.id);
    dismissUndo();
  };

  const runConfirm = () => {
    const action = confirm?.onConfirm;
    setConfirm(null);
    action?.();
  };

  // ---------- Reminder handlers ----------

  const openReminder = (todo: Todo) => {
    setReminder({ todoId: todo.id, todoTitle: todo.title });
    setReminderDays("");
  };

  const saveReminder = async () => {
    const days = parseInt(reminderDays, 10);
    if (!reminder || isNaN(days) || days < 1) return;

    const todo = active.todos.find((t) => t.id === reminder.todoId);
    if (!todo) return;

    if (todo.notificationId) {
      await cancelReminder(todo);
    }

    const seconds = days * SECONDS_PER_DAY;

    const id = await Notifications.scheduleNotificationAsync({
      content: {
        title: active.name,
        body: todo.title.split("\n")[0],
        data: { todoId: todo.id, listId: active.id },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds,
        repeats: true,
      },
    });

    const nextTrigger = Date.now() + seconds * 1000;

    updateTodos((todos) =>
      todos.map((t) =>
        t.id === todo.id
          ? { ...t, notificationId: id, reminderNextDate: nextTrigger }
          : t,
      ),
    );

    setReminder(null);
    setReminderDays("");
  };

  const clearReminder = async () => {
    if (!reminder) return;
    const todo = active.todos.find((t) => t.id === reminder.todoId);
    if (todo) await cancelReminder(todo);
    updateTodos((todos) =>
      todos.map((t) =>
        t.id === reminder.todoId
          ? { ...t, notificationId: undefined, reminderNextDate: undefined }
          : t,
      ),
    );
    setReminder(null);
    setReminderDays("");
  };

  const currentReminderHasReminder = useMemo(() => {
    if (!reminder) return false;
    const todo = active.todos.find((t) => t.id === reminder.todoId);
    return !!todo?.notificationId;
  }, [reminder, active.todos]);

  const currentReminderNextDate = useMemo(() => {
    if (!reminder) return undefined;
    const todo = active.todos.find((t) => t.id === reminder.todoId);
    return todo?.reminderNextDate;
  }, [reminder, active.todos]);

  const currentReminderCreatedAt = useMemo(() => {
    if (!reminder) return undefined;
    const todo = active.todos.find((t) => t.id === reminder.todoId);
    return todo?.createdAt;
  }, [reminder, active.todos]);

  // ---------- Notification tap → switch tab ----------

  const goToList = (listId: string) => {
    setLists((prev) => {
      if (prev.some((l) => l.id === listId)) {
        setActiveId(listId);
        setEditingId(null);
        setRenaming(false);
      }
      return prev;
    });
  };

  useEffect(() => {
    if (!loaded) return;
    const sub = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        const data = response.notification.request.content.data as
          | { listId?: string; todoId?: string }
          | undefined;
        if (data?.listId) goToList(data.listId);
      },
    );
    return () => sub.remove();
  }, [loaded]);

  useEffect(() => {
    if (!loaded) return;
    Notifications.getLastNotificationResponseAsync().then((response) => {
      const data = response?.notification.request.content.data as
        | { listId?: string; todoId?: string }
        | undefined;
      if (data?.listId) goToList(data.listId);
    });
  }, [loaded]);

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
          <View className="flex-row items-end bg-strip pt-2.5 pl-2.5">
            <ReorderableList
              ref={tabsRef}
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
              onPress={() => setThemePickerOpen(true)}
              className="w-8 h-8 rounded-2xl ml-1 mb-1 items-center justify-center"
              style={({ pressed }) =>
                pressed ? { backgroundColor: colors.card } : undefined
              }
              accessibilityRole="button"
              accessibilityLabel="Change accent color"
            >
              <Feather name="droplet" size={18} color={colors.inkSoft} />
            </Pressable>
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
            <View className="flex-row items-start gap-3 mt-[18px]">
              <View className="flex-1">
                {renaming ? (
                  <TextInput
                    className="p-0 text-[30px] leading-9 font-semibold text-ink border-b-2 border-accent"
                    style={{
                      height: 40,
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
                      height: 40,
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
                  text.trim() ? "bg-accent" : "bg-card border border-line",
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
              itemLayoutAnimation={ROW_LAYOUT_TRANSITION}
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
                  onToggleStar={toggleStar}
                  onStartEdit={startEdit}
                  onSaveEdit={saveEdit}
                  onCancelEdit={() => setEditingId(null)}
                  onDelete={deleteTodo}
                  onPressDate={openReminder}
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
              className="w-full max-w-[380px] bg-bg rounded-md border border-line p-5"
              onPress={() => {}}
            >
              <View className="flex-row items-center gap-3">
                <View className="w-10 h-10 rounded-lg bg-dangerSoft items-center justify-center">
                  <Feather name="trash-2" size={20} color={colors.danger} />
                </View>
                <Text
                  className="flex-1 text-lg font-semibold text-ink"
                  style={{ letterSpacing: -0.3 }}
                  numberOfLines={2}
                >
                  {confirm?.title}
                </Text>
              </View>
              <Text className="text-sm leading-5 text-inkSoft mt-3">
                {confirm?.message}
              </Text>
              <View className="flex-row justify-end gap-2.5 mt-[22px]">
                <Pressable
                  onPress={() => setConfirm(null)}
                  className="min-w-[92px] h-[42px] rounded-sm px-4 items-center justify-center bg-card border border-line"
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
                  className="min-w-[92px] h-[42px] rounded-sm px-4 items-center justify-center bg-card border border-line"
                  style={({ pressed }) =>
                    pressed
                      ? { opacity: 0.85, transform: [{ scale: 0.97 }] }
                      : undefined
                  }
                  accessibilityRole="button"
                  accessibilityLabel={confirm?.confirmLabel ?? "Confirm"}
                >
                  <Text className="text-[15px] font-semibold text-danger">
                    {confirm?.confirmLabel}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </Modal>

        {/* Reminder dialog */}
        <ReminderModal
          visible={reminder !== null}
          todoTitle={reminder?.todoTitle ?? ""}
          daysText={reminderDays}
          onChangeDays={setReminderDays}
          onSave={saveReminder}
          onClear={clearReminder}
          onCancel={() => {
            setReminder(null);
            setReminderDays("");
          }}
          hasReminder={currentReminderHasReminder}
          nextDate={currentReminderNextDate}
          createdAt={currentReminderCreatedAt}
        />

        {/* Theme picker */}
        <ThemePickerModal
          visible={themePickerOpen}
          onClose={() => setThemePickerOpen(false)}
        />

        {/* Undo snackbar */}
        {undo && (
          <Reanimated.View
            entering={FadeInDown.duration(200)}
            exiting={FadeOutDown.duration(200)}
            pointerEvents="box-none"
            style={{
              position: "absolute",
              left: 20,
              right: 20,
              bottom: 24 + (Platform.OS === "android" ? keyboardHeight : 0),
            }}
          >
            <View className="flex-row items-center gap-3 bg-card border border-line rounded-lg pl-4 pr-2 py-2">
              <Text className="flex-1 text-sm text-ink" numberOfLines={1}>
                Closed "{undo.list.name}"
              </Text>
              <Pressable
                onPress={undoClose}
                hitSlop={8}
                className="h-9 px-3 rounded-sm items-center justify-center"
                style={({ pressed }) =>
                  pressed
                    ? { opacity: 0.85, transform: [{ scale: 0.97 }] }
                    : undefined
                }
                accessibilityRole="button"
                accessibilityLabel={`Undo closing ${undo.list.name}`}
              >
                <Text className="text-[15px] font-semibold text-accent">
                  Undo
                </Text>
              </Pressable>
            </View>
          </Reanimated.View>
        )}
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}
