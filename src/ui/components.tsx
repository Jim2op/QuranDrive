import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colours } from './theme';
import { useNavigation } from './navigation';

export const attempt = (work: Promise<unknown>) => {
  work.catch(error =>
    Alert.alert('Something went wrong', String(error?.message ?? error)),
  );
};

export function Header(props: {
  title: string;
  subtitle?: string;
  back?: boolean;
}) {
  const { back, canGoBack } = useNavigation();
  return (
    <View style={styles.header}>
      {props.back !== false && canGoBack && (
        <Pressable
          onPress={back}
          style={styles.back}
          accessibilityRole="button"
        >
          <Text style={styles.accent}>‹ Back</Text>
        </Pressable>
      )}
      <Text style={styles.heading}>{props.title}</Text>
      {props.subtitle ? (
        <Text style={styles.subtitle}>{props.subtitle}</Text>
      ) : null}
    </View>
  );
}

export function Row(props: {
  title: string;
  subtitle?: string;
  onPress: () => void;
  action?: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Shows a remove (✕) button at the end of the row. */
  onRemove?: () => void;
  removeLabel?: string;
  highlighted?: boolean;
}) {
  return (
    <View style={[styles.row, props.highlighted && styles.highlighted]}>
      <Pressable
        style={styles.rowText}
        onPress={props.onPress}
        accessibilityRole="button"
      >
        <Text style={styles.title}>{props.title}</Text>
        {props.subtitle ? (
          <Text style={styles.subtitle}>{props.subtitle}</Text>
        ) : null}
      </Pressable>
      {props.action !== undefined && (
        <Pressable
          style={styles.rowAction}
          onPress={props.onAction ?? props.onPress}
          accessibilityRole="button"
          accessibilityLabel={props.actionLabel}
        >
          <Text style={styles.accent}>{props.action}</Text>
        </Pressable>
      )}
      {props.onRemove && (
        <Pressable
          style={styles.rowAction}
          onPress={props.onRemove}
          accessibilityRole="button"
          accessibilityLabel={props.removeLabel ?? 'Remove'}
        >
          <Text style={styles.remove}>✕</Text>
        </Pressable>
      )}
    </View>
  );
}

export function Button(props: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  small?: boolean;
}) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="button"
      style={[
        styles.button,
        props.primary && styles.primary,
        props.small && styles.small,
      ]}
    >
      <Text style={[styles.buttonText, props.primary && styles.primaryText]}>
        {props.label}
      </Text>
    </Pressable>
  );
}

export function SearchBox(props: {
  value: string;
  onChange: (text: string) => void;
  placeholder: string;
}) {
  return (
    <TextInput
      style={styles.search}
      value={props.value}
      onChangeText={props.onChange}
      placeholder={props.placeholder}
      placeholderTextColor={colours.muted}
      autoCorrect={false}
    />
  );
}

export function Loading(props: {
  what: string;
  failed?: boolean;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.centre}>
      {props.failed ? (
        <>
          <Text style={styles.title}>Could not load {props.what}</Text>
          {props.onRetry && (
            <Button label="Try again" onPress={props.onRetry} />
          )}
        </>
      ) : (
        <ActivityIndicator size="large" color={colours.accent} />
      )}
    </View>
  );
}

export const SectionHeading = ({ title }: { title: string }) => (
  <Text style={styles.section}>{title}</Text>
);

export const styles = StyleSheet.create({
  centre: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
    padding: 32,
  },
  header: { paddingHorizontal: 20, paddingBottom: 8 },
  heading: {
    color: colours.text,
    fontSize: 32,
    fontWeight: '800',
    marginTop: 8,
  },
  back: {
    paddingTop: 12,
    minHeight: 48,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  accent: { color: colours.accent, fontSize: 20, fontWeight: '700' },
  search: {
    marginHorizontal: 20,
    marginBottom: 8,
    paddingHorizontal: 16,
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: colours.surface,
    color: colours.text,
    fontSize: 18,
  },
  section: {
    color: colours.muted,
    fontSize: 15,
    fontWeight: '800',
    textTransform: 'uppercase',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 6,
    backgroundColor: colours.background,
  },
  row: {
    flexDirection: 'row',
    minHeight: 72,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colours.border,
  },
  highlighted: { backgroundColor: colours.surface },
  rowText: {
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingLeft: 20,
    gap: 2,
  },
  remove: { color: colours.muted, fontSize: 20, fontWeight: '700' },
  rowAction: { width: 72, alignItems: 'center', justifyContent: 'center' },
  title: { color: colours.text, fontSize: 20, fontWeight: '700' },
  subtitle: { color: colours.muted, fontSize: 16, fontWeight: '500' },
  button: {
    minHeight: 56,
    paddingHorizontal: 20,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colours.border,
  },
  small: { minHeight: 44, paddingHorizontal: 14 },
  buttonText: { color: colours.text, fontSize: 17, fontWeight: '800' },
  primary: { backgroundColor: colours.accent, borderColor: colours.accent },
  primaryText: { color: colours.onAccent },
});
