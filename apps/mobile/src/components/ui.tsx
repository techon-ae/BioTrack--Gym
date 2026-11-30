/** The app's version of @biometric/ui: the same shapes and colours, drawn with native views. */
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type ViewStyle,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { AlertCircle, ArrowLeft, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Search, X, type LucideIcon } from "lucide-react-native";
import { buzz } from "@/lib/feedback";
import { colors, font, gradients, radius, shadow } from "@/theme";

// ── Text ──

type Weight = keyof typeof font;
export const T: React.FC<TextProps & { size?: number; weight?: Weight; color?: string; center?: boolean }> = ({
  size = 14,
  weight = "regular",
  color = colors.ink,
  center,
  style,
  ...props
}) => (
  <Text
    {...props}
    style={[{ fontFamily: font[weight], fontSize: size, lineHeight: Math.round(size * 1.4), color }, center && { textAlign: "center" }, style]}
  />
);

// ── Page frame ──

interface ScreenProps {
  title?: string;
  subtitle?: string;
  /** Shows a round back button (pages opened from another page). */
  back?: boolean;
  action?: React.ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Tab pages leave the bottom edge to the tab bar. */
  tab?: boolean;
  /** Called when the person scrolls near the end, to load the next page. */
  onEndReached?: () => void;
  /** A button floating above the page, in thumb reach. */
  floating?: React.ReactNode;
  children: React.ReactNode;
}

export const Screen: React.FC<ScreenProps> = ({ title, subtitle, back, action, refreshing, onRefresh, tab, onEndReached, floating, children }) => {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.page} edges={tab ? ["top", "left", "right"] : ["top", "left", "right", "bottom"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {(title || back) && (
          <View style={styles.header}>
            {back && <IconButton icon={ArrowLeft} label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />}
            <View style={{ flex: 1 }}>
              <T size={back ? 18 : 22} weight="semibold" numberOfLines={1} accessibilityRole="header">
                {title}
              </T>
              {subtitle ? (
                <T size={13} color={colors.ink2} numberOfLines={1}>
                  {subtitle}
                </T>
              ) : null}
            </View>
            {action}
          </View>
        )}
        <ScrollView
          contentContainerStyle={[styles.content, Boolean(floating) && { paddingBottom: 96 }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          scrollEventThrottle={200}
          onScroll={
            onEndReached &&
            (({ nativeEvent: e }) => {
              if (e.layoutMeasurement.height + e.contentOffset.y >= e.contentSize.height - 400) onEndReached();
            })
          }
          refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} /> : undefined}
        >
          {children}
        </ScrollView>
        {floating ? <View style={styles.floating}>{floating}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export const Card: React.FC<{ children: React.ReactNode; style?: StyleProp<ViewStyle> }> = ({ children, style }) => (
  <View style={[styles.card, style]}>{children}</View>
);

/** A card that is a list: rows with thin lines between them. */
export const ListCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <View style={[styles.card, { paddingVertical: 4, paddingHorizontal: 0, gap: 0 }]}>
    {React.Children.toArray(children).map((child, i) => (
      <View key={i} style={i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }}>
        {child}
      </View>
    ))}
  </View>
);

interface RowProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  /** Shown before the text instead of an icon (an avatar). */
  left?: React.ReactNode;
  right?: React.ReactNode;
  onPress?: () => void;
  struck?: boolean;
}

export const Row: React.FC<RowProps> = ({ title, subtitle, icon: Icon, left, right, onPress, struck }) => (
  <Pressable
    onPress={onPress}
    disabled={!onPress}
    accessibilityRole={onPress ? "button" : undefined}
    style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.rowHover }]}
  >
    {left}
    {Icon && (
      <View style={styles.rowIcon}>
        <Icon size={18} color={colors.primary} />
      </View>
    )}
    <View style={{ flex: 1 }}>
      <T weight="medium" color={struck ? colors.ink3 : colors.ink} style={struck && { textDecorationLine: "line-through" }}>
        {title}
      </T>
      {subtitle ? (
        <T size={12} color={colors.ink2}>
          {subtitle}
        </T>
      ) : null}
    </View>
    {right}
    {onPress && <ChevronRight size={18} color={colors.ink3} />}
  </Pressable>
);

// ── Buttons ──

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: "primary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
}

export const Button: React.FC<ButtonProps> = ({ label, onPress, variant = "primary", size = "md", loading, disabled, icon: Icon, style }) => {
  const off = disabled || loading;
  const height = size === "sm" ? 36 : size === "lg" ? 52 : 44;
  const color = variant === "primary" || variant === "danger" ? "#fff" : variant === "ghost" ? colors.primary : colors.ink;
  return (
    <Pressable
      onPress={() => {
        buzz();
        onPress();
      }}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        { height, paddingHorizontal: size === "sm" ? 14 : 20 },
        variant === "primary" && shadow.glow,
        variant === "outline" && styles.outline,
        variant === "danger" && { backgroundColor: colors.bad },
        off && { opacity: 0.5 },
        pressed && { transform: [{ scale: 0.98 }] },
        style,
      ]}
    >
      {variant === "primary" && <LinearGradient colors={gradients.button} style={[StyleSheet.absoluteFill, { borderRadius: radius.control }]} />}
      {loading ? (
        <ActivityIndicator color={color} />
      ) : (
        <>
          {Icon && (
            // In a view, so the icon stays above the gradient in the web preview too.
            <View>
              <Icon size={size === "sm" ? 16 : 18} color={color} />
            </View>
          )}
          <T size={size === "sm" ? 13 : 15} weight="semibold" color={color}>
            {label}
          </T>
        </>
      )}
    </Pressable>
  );
};

export const IconButton: React.FC<{ icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean }> = ({ icon: Icon, label, onPress, disabled }) => (
  <Pressable
    onPress={onPress}
    disabled={disabled}
    accessibilityRole="button"
    accessibilityLabel={label}
    hitSlop={6}
    style={({ pressed }) => [styles.iconButton, disabled && { opacity: 0.4 }, pressed && { transform: [{ scale: 0.95 }] }]}
  >
    <Icon size={18} color={colors.ink} />
  </Pressable>
);

/** Arrows around a month or week name. */
export const Switcher: React.FC<{ label: string; onPrevious: () => void; onNext: () => void; nextDisabled?: boolean }> = ({ label, onPrevious, onNext, nextDisabled }) => (
  <View style={styles.switcher}>
    <IconButton icon={ChevronLeft} label="Previous" onPress={onPrevious} />
    <T weight="semibold">{label}</T>
    <IconButton icon={ChevronRight} label="Next" onPress={onNext} disabled={nextDisabled} />
  </View>
);

// ── Fields ──

interface FieldProps extends TextInputProps {
  label?: string;
  error?: string | null;
  icon?: LucideIcon;
  trailing?: React.ReactNode;
  pill?: boolean;
}

export const Field: React.FC<FieldProps> = ({ label, error, icon: Icon, trailing, pill, style, multiline, ...props }) => {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <T size={12} weight="medium" color={colors.ink2}>
          {label}
        </T>
      ) : null}
      <View
        style={[
          styles.field,
          pill && { borderRadius: radius.control, height: 52 },
          multiline && { height: 96, alignItems: "flex-start", paddingVertical: 8 },
          focused && { borderColor: colors.primary },
          Boolean(error) && { borderColor: colors.bad },
        ]}
      >
        {Icon && <Icon size={18} color={colors.ink3} />}
        <TextInput
          {...props}
          multiline={multiline}
          accessibilityLabel={label ?? props.placeholder}
          placeholderTextColor={colors.ink3}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={[styles.input, multiline && { textAlignVertical: "top", height: "100%" }, style]}
        />
        {trailing}
      </View>
      {error ? (
        <T size={12} weight="medium" color={colors.bad}>
          {error}
        </T>
      ) : null}
    </View>
  );
};

/** A box that opens something to choose from (a list, a calendar). */
export const PickerBox: React.FC<{ label: string; value: string | null; placeholder: string; onPress: () => void }> = ({ label, value, placeholder, onPress }) => (
  <View style={{ gap: 6 }}>
    <T size={12} weight="medium" color={colors.ink2}>
      {label}
    </T>
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value ?? placeholder}`} style={styles.field}>
      <T style={{ flex: 1 }} color={value ? colors.ink : colors.ink3}>
        {value ?? placeholder}
      </T>
      <ChevronDown size={18} color={colors.ink3} />
    </Pressable>
  </View>
);

/** A panel that slides up from the bottom. */
export const Sheet: React.FC<{ visible: boolean; title: string; onClose: () => void; children: React.ReactNode }> = ({ visible, title, onClose, children }) => {
  const close = useRef(onClose);
  close.current = onClose;
  const [pull] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderRelease: (_, g) => {
        if (g.dy > 50) close.current();
      },
    })
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <SafeAreaView edges={["bottom"]} style={styles.sheet}>
          <View {...pull.panHandlers} style={{ gap: 12, paddingTop: 10 }}>
            <View style={styles.grabber} />
            <T size={16} weight="semibold">
              {title}
            </T>
          </View>
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
};

export function Select<V extends string>({
  label,
  value,
  options,
  onChange,
  placeholder = "Choose",
}: {
  label: string;
  value: V | null;
  options: { value: V; label: string }[];
  onChange: (value: V) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PickerBox label={label} value={options.find((o) => o.value === value)?.label ?? null} placeholder={placeholder} onPress={() => setOpen(true)} />
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        {options.length === 0 && <T color={colors.ink2}>Nothing to choose from.</T>}
        {options.map((o) => (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: o.value === value }}
            onPress={() => {
              onChange(o.value);
              setOpen(false);
            }}
            style={[styles.option, o.value === value && { backgroundColor: colors.primarySoft }]}
          >
            <T weight={o.value === value ? "semibold" : "regular"} color={o.value === value ? colors.primary : colors.ink}>
              {o.label}
            </T>
          </Pressable>
        ))}
      </Sheet>
    </>
  );
}

export function Segmented<V extends string>({ value, options, onChange }: { value: V; options: { value: V; label: string }[]; onChange: (value: V) => void }) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          accessibilityRole="tab"
          accessibilityState={{ selected: o.value === value }}
          style={[styles.segment, o.value === value && [{ backgroundColor: colors.surface }, shadow.card]]}
        >
          <T size={13} weight="semibold" color={o.value === value ? colors.ink : colors.ink2}>
            {o.label}
          </T>
        </Pressable>
      ))}
    </View>
  );
}

// ── Status ──

type Tone = "success" | "warning" | "danger" | "info" | "neutral";
const TONES: Record<Tone, { bg: string; fg: string }> = {
  success: { bg: colors.okSoft, fg: colors.ok },
  warning: { bg: colors.warnSoft, fg: colors.warn },
  danger: { bg: colors.badSoft, fg: colors.bad },
  info: { bg: colors.infoSoft, fg: colors.info },
  neutral: { bg: colors.panel, fg: colors.ink2 },
};

/** Green = good, amber = waiting, red = problem, blue = information (the web app's mapping). */
const STATUS_TONE: Record<string, Tone> = {
  PRESENT: "success",
  APPROVED: "success",
  PENDING: "warning",
  HALF_DAY: "warning",
  INCOMPLETE: "warning",
  ABSENT: "danger",
  REJECTED: "danger",
  LEAVE: "info",
  HOLIDAY: "info",
  WEEKEND: "info",
  REVOKED: "info",
  AT_WORK: "success",
};

export const Badge: React.FC<{ status: string; label?: string }> = ({ status, label }) => {
  const tone = TONES[STATUS_TONE[status] ?? "neutral"];
  const text = label ?? status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, " ");
  return (
    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
      <T size={12} weight="medium" color={tone.fg}>
        {text}
      </T>
    </View>
  );
};

export const StatTile: React.FC<{ label: string; value: string | number; hint?: string; icon?: LucideIcon; featured?: boolean }> = ({ label, value, hint, icon: Icon, featured }) => (
  <View style={[styles.tile, featured && shadow.glow]}>
    {featured && <LinearGradient colors={gradients.featured} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: radius.tile }]} />}
    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
      <T size={12} weight="medium" color={featured ? "rgba(255,255,255,0.75)" : colors.ink2} style={{ flex: 1 }}>
        {label}
      </T>
      {Icon && (
        <View style={[styles.tileIcon, featured && { backgroundColor: "rgba(255,255,255,0.2)" }]}>
          <Icon size={16} color={featured ? "#fff" : colors.primary} />
        </View>
      )}
    </View>
    <T size={22} weight="semibold" color={featured ? "#fff" : colors.ink} numberOfLines={1} adjustsFontSizeToFit>
      {value}
    </T>
    {hint ? (
      <T size={12} color={featured ? "rgba(255,255,255,0.65)" : colors.ink3}>
        {hint}
      </T>
    ) : null}
  </View>
);

/** A small labelled value, used in rows of three. */
export const Figure: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <View style={{ flex: 1, backgroundColor: colors.rowHover, borderRadius: 12, paddingVertical: 10, alignItems: "center" }}>
    <T size={12} color={colors.ink2}>
      {label}
    </T>
    <T weight="semibold" numberOfLines={1} adjustsFontSizeToFit>
      {value}
    </T>
  </View>
);

export const Grid: React.FC<{ children: React.ReactNode }> = ({ children }) => <View style={styles.grid}>{children}</View>;

export const Notice: React.FC<{ message?: string | null; tone?: "danger" | "success" | "info" | "warning" }> = ({ message, tone = "danger" }) => {
  if (!message) return null;
  const { bg, fg } = TONES[tone];
  const Icon = tone === "success" ? CheckCircle2 : AlertCircle;
  return (
    <View accessibilityRole="alert" style={[styles.notice, { backgroundColor: bg }]}>
      <Icon size={18} color={fg} />
      <T size={13} color={fg} style={{ flex: 1 }}>
        {message}
      </T>
    </View>
  );
};

export const Empty: React.FC<{ icon: LucideIcon; title: string; description?: string }> = ({ icon: Icon, title, description }) => (
  <View style={styles.empty}>
    <View style={[styles.rowIcon, { width: 52, height: 52, borderRadius: 26 }]}>
      <Icon size={24} color={colors.primary} />
    </View>
    <T weight="semibold" center>
      {title}
    </T>
    {description ? (
      <T size={13} color={colors.ink2} center>
        {description}
      </T>
    ) : null}
  </View>
);

export const Skeleton: React.FC<{ height?: number }> = ({ height = 72 }) => {
  const [fade] = useState(() => new Animated.Value(0.5));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(fade, { toValue: 1, duration: 650, useNativeDriver: true }),
        Animated.timing(fade, { toValue: 0.5, duration: 650, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [fade]);
  return <Animated.View style={[styles.skeleton, { height, opacity: fade }]} />;
};

export const Loading = () => (
  <View accessibilityLabel="Loading" style={{ gap: 12 }}>
    <Skeleton height={96} />
    <Skeleton />
    <Skeleton />
  </View>
);

export interface PagedState {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  fetchNextPage: () => unknown;
}

/** The end of a paged list: loading the next page, or a button for it. */
export const MoreRows: React.FC<{ list: PagedState }> = ({ list }) =>
  list.hasNextPage ? <Button label="Load more" variant="outline" loading={list.isFetchingNextPage} onPress={() => void list.fetchNextPage()} /> : null;

/** For Screen onEndReached: asks for the next page once. */
export const loadMore = (list: PagedState & { isFetching: boolean }) => () => {
  if (list.hasNextPage && !list.isFetching) void list.fetchNextPage();
};

/** A row of choices that scrolls sideways. */
export function Chips<V extends string>({ value, options, onChange }: { value: V; options: { value: V; label: string; count?: number }[]; onChange: (value: V) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => {
              buzz();
              onChange(o.value);
            }}
            style={[styles.chip, on && { backgroundColor: colors.primary, borderColor: colors.primary }]}
          >
            <T size={13} weight="semibold" color={on ? "#fff" : colors.ink}>
              {o.count === undefined ? o.label : `${o.label}  ${o.count}`}
            </T>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export const SearchField: React.FC<{ value: string; onChange: (text: string) => void; placeholder: string }> = ({ value, onChange, placeholder }) => (
  <Field
    pill
    icon={Search}
    placeholder={placeholder}
    value={value}
    onChangeText={onChange}
    autoCapitalize="none"
    autoCorrect={false}
    returnKeyType="search"
    maxLength={100}
    trailing={
      value ? (
        <Pressable onPress={() => onChange("")} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10}>
          <X size={18} color={colors.ink2} />
        </Pressable>
      ) : undefined
    }
  />
);

export const Avatar: React.FC<{ name: string; size?: number }> = ({ name, size = 40 }) => (
  <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" }}>
    <T size={Math.round(size * 0.34)} weight="semibold" color={colors.primary}>
      {name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0].toUpperCase())
        .join("") || "?"}
    </T>
  </View>
);

/** Loading, failure (with a retry) or the content, for one query. */
export function Loaded<D>({
  query,
  children,
}: {
  query: { data: D | undefined; error: unknown; isPending: boolean; refetch: () => unknown };
  children: (data: D) => React.ReactNode;
}) {
  if (query.data !== undefined) {
    return (
      <>
        {Boolean(query.error) && <Notice tone="warning" message="Could not refresh. This may be out of date." />}
        {children(query.data)}
      </>
    );
  }
  if (query.isPending) return <Loading />;
  return (
    <Card>
      <Notice message={query.error instanceof Error ? query.error.message : "Could not load this."} />
      <Button label="Try again" variant="outline" onPress={() => void query.refetch()} />
    </Card>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.page },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, minHeight: 60 },
  content: { padding: 16, paddingTop: 4, paddingBottom: 32, gap: 14, width: "100%", maxWidth: 640, alignSelf: "center" },
  card: { backgroundColor: colors.surface, borderRadius: radius.panel, padding: 18, gap: 12, ...shadow.card },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12, minHeight: 56 },
  rowIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  button: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderRadius: radius.control },
  outline: { backgroundColor: colors.surface, borderWidth: 1, borderColor: "#cbd5e1" },
  iconButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", ...shadow.card },
  switcher: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  field: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 46, paddingHorizontal: 16, borderRadius: radius.field, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  input: { flex: 1, fontFamily: font.regular, fontSize: 15, color: colors.ink, padding: 0, outlineWidth: 0 },
  backdrop: { flex: 1, backgroundColor: "rgba(17,24,39,0.4)" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.panel, borderTopRightRadius: radius.panel, paddingHorizontal: 20, gap: 12, maxHeight: "85%" },
  grabber: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line },
  option: { paddingHorizontal: 16, paddingVertical: 13, borderRadius: radius.field },
  segmented: { flexDirection: "row", backgroundColor: "#e0e4ee", borderRadius: radius.control, padding: 4, gap: 4 },
  segment: { flex: 1, height: 34, borderRadius: radius.control, alignItems: "center", justifyContent: "center" },
  badge: { alignSelf: "flex-start", borderRadius: radius.control, paddingHorizontal: 10, paddingVertical: 2 },
  tile: { flexGrow: 1, flexBasis: "45%", backgroundColor: colors.surface, borderRadius: radius.tile, paddingHorizontal: 14, paddingVertical: 12, gap: 4, ...shadow.card },
  tileIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  notice: { flexDirection: "row", gap: 8, borderRadius: radius.field, paddingHorizontal: 14, paddingVertical: 12 },
  floating: { position: "absolute", right: 16, bottom: 16 },
  skeleton: { backgroundColor: "#dde2ee", borderRadius: radius.tile },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, justifyContent: "center" },
  empty: { alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 28, paddingHorizontal: 12 },
});
