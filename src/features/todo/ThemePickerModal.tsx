// src/features/todo/ThemePickerModal.tsx
import { Feather } from "@expo/vector-icons";
import { Modal, Pressable, Text, View } from "react-native";
import { THEMES, ThemeName, useTheme } from "../../theme/ThemeProvider";

type Props = {
  visible: boolean;
  onClose: () => void;
};

export default function ThemePickerModal({ visible, onClose }: Props) {
  const { theme, setTheme, raw: colors } = useTheme();

  const names = Object.keys(THEMES) as ThemeName[];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <Pressable
        className="flex-1 bg-backdrop items-center justify-center px-8"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Dismiss theme picker"
      >
        <Pressable
          className="w-full max-w-[380px] bg-bg rounded-md border border-line p-5"
          onPress={() => {}}
        >
          <View className="flex-row items-center gap-3">
            <View className="w-10 h-10 rounded-lg bg-accentSoft items-center justify-center">
              <Feather name="droplet" size={20} color={colors.accent} />
            </View>
            <Text
              className="flex-1 text-lg font-semibold text-ink"
              style={{ letterSpacing: -0.3 }}
            >
              Accent color
            </Text>
          </View>
          <Text className="text-sm leading-5 text-inkSoft mt-3">
            Pick a color for buttons, highlights and reminders.
          </Text>

          <View className="flex-row flex-wrap gap-3 mt-4">
            {names.map((name) => {
              const hex = THEMES[name];
              const selected = name === theme;
              return (
                <Pressable
                  key={name}
                  onPress={() => setTheme(name)}
                  className="w-12 h-12 rounded-full items-center justify-center border-2"
                  style={{
                    backgroundColor: hex,
                    borderColor: selected ? "#FFFFFF" : "transparent",
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Use ${name} accent`}
                  accessibilityState={{ selected }}
                >
                  {selected && (
                    <Feather name="check" size={20} color="#0A0D12" />
                  )}
                </Pressable>
              );
            })}
          </View>

          <View className="flex-row justify-end mt-[22px]">
            <Pressable
              onPress={onClose}
              className="min-w-[92px] h-[42px] rounded-sm px-4 items-center justify-center bg-card border border-line"
              style={({ pressed }) =>
                pressed
                  ? { opacity: 0.85, transform: [{ scale: 0.97 }] }
                  : undefined
              }
              accessibilityRole="button"
              accessibilityLabel="Done"
            >
              <Text className="text-[15px] font-semibold text-accent">
                Done
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
