import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronDown, ChevronUp, LayoutGrid, X } from 'lucide-react-native';
import theme from '../ui/theme';
import { useAppearance } from '../ui/AppearanceContext';
import activityColors from './activity-colors';
import sectionLayout from '../ui/section-layout';

export const colors = theme.colors;
export const palettes = theme.lightPalettes;
export function personColor(event, kids = [], currentPalettes = palettes) {
  const activity = activityColors.activityPalette(event, currentPalettes);
  if (activity) return activity;
  const kid = (Array.isArray(kids) ? kids : []).find(person => person && (person.name === event?.child
    || (person.id != null && event?.child != null && String(person.id) === String(event.child))));
  return currentPalettes[event?.style] || currentPalettes[kid?.palette] || currentPalettes.blue;
}
export function useCalendarUi() {
  const appearance = useAppearance();
  const u = useMemo(() => createUiStyles(appearance.colors), [appearance.colors]);
  return { ...appearance, u };
}
export function Button({ children, onPress, secondary, danger, disabled, icon: Icon, style, label }) {
  const { colors, u } = useCalendarUi();
  const color = danger ? colors.error : secondary ? colors.primary : colors.onPrimary;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [u.button, secondary && u.secondaryButton, danger && u.dangerButton, style, (pressed || disabled) && { opacity: 0.5 }]}>
    {Icon && <Icon size={18} color={color} />}<Text style={[u.buttonText, { color }]}>{children}</Text>
  </Pressable>;
}
export function IconButton({ icon: Icon, label, onPress, color, disabled, style }) {
  const { colors, u } = useCalendarUi();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [u.iconButton, style, (pressed || disabled) && { opacity: 0.45 }]}><Icon size={21} color={color || colors.ink} strokeWidth={1.8} /></Pressable>;
}
export function Field({ label, value, onChangeText, error, multiline, style, inputRef, onLayout, onFocus, onBlur, ...props }) {
  const { colors, u } = useCalendarUi(), [focused, setFocused] = useState(false);
  return <View onLayout={onLayout} style={[u.field, style]}><Text style={u.label}>{label}</Text><TextInput ref={inputRef} accessibilityLabel={label} value={value == null ? '' : String(value)} onChangeText={onChangeText}
    placeholderTextColor={colors.muted} selectionColor={colors.primary} multiline={multiline}
    onFocus={event => { setFocused(true); onFocus?.(event); }} onBlur={event => { setFocused(false); onBlur?.(event); }}
    style={[u.input, multiline && { minHeight: 90, textAlignVertical: 'top' }, focused && { backgroundColor: colors.inputFocused, borderColor: colors.primary }, error && { borderColor: colors.error }]} {...props} />
    {!!error && <Text accessibilityRole="alert" style={u.error}>{error}</Text>}
  </View>;
}
export function ChoiceRow({ options, value, onChange, label, disabled }) {
  const { colors, u } = useCalendarUi();
  return <View style={u.choices} accessibilityLabel={label}>{options.map(option => {
    const selected = Array.isArray(value) ? value.includes(option.value) : value === option.value;
    return <Pressable key={String(option.value)} accessibilityRole="button" accessibilityState={{ selected, disabled: !!disabled }} disabled={disabled} onPress={() => onChange(option.value)}
      style={[u.choice, selected && u.choiceSelected, disabled && { opacity: 0.5 }]}>{option.color && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: option.color }} />}<Text style={[u.choiceText, selected && { color: colors.onPrimary }]}>{option.label}</Text></Pressable>;
  })}</View>;
}
export function Sheet({ title, closeLabel, onClose, onShow, busy, children, visible = true }) {
  const { u } = useCalendarUi();
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true, changed = false;
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { changed = true; setReduceMotion(value); });
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active && !changed) setReduceMotion(value); }).catch(() => {});
    return () => { active = false; listener.remove(); };
  }, []);
  return <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'slide'} presentationStyle="overFullScreen" supportedOrientations={['portrait', 'landscape']} statusBarTranslucent onShow={onShow} onRequestClose={() => { if (!busy) onClose(); }}>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={u.modal}>
      <Pressable accessible={false} importantForAccessibility="no-hide-descendants" disabled={busy} onPress={onClose} style={StyleSheet.absoluteFill} />
      <SafeAreaView accessibilityViewIsModal onAccessibilityEscape={() => { if (!busy) onClose(); }} edges={['bottom', 'left', 'right']} style={u.sheet}>
        <View style={u.handle} /><View style={u.sheetHeading}><Text accessibilityRole="header" style={u.sheetTitle}>{title}</Text><IconButton icon={X} label={closeLabel} onPress={onClose} disabled={busy} /></View>
        {children}
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}
export function createUiStyles(colors) {
  const surface = colors.surface || colors.white, error = colors.error || colors.red;
  return StyleSheet.create({
  button: { minHeight: 48, backgroundColor: colors.primary, borderRadius: 13, paddingVertical: 12, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  secondaryButton: { backgroundColor: surface, borderWidth: 1, borderColor: colors.line }, dangerButton: { backgroundColor: colors.errorSoft || colors.redSoft, borderWidth: 1, borderColor: colors.line }, buttonText: { fontSize: 15, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 13 },
  modal: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: colors.backdrop || 'rgba(18,38,49,.36)' }, sheet: { width: '100%', maxWidth: 640, maxHeight: '93%', backgroundColor: surface, borderTopLeftRadius: 25, borderTopRightRadius: 25, paddingTop: 9, flexShrink: 1, overflow: 'hidden' }, handle: { width: 35, height: 4, backgroundColor: colors.line, borderRadius: 3, alignSelf: 'center' }, sheetHeading: { paddingLeft: 20, paddingRight: 9, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 12, justifyContent: 'space-between' }, sheetTitle: { fontSize: 18, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  field: { gap: 7, marginBottom: 17 }, label: { color: colors.ink, fontSize: 13, fontWeight: '600' }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.input || colors.page, color: colors.ink, padding: 13, fontSize: 16 },
  error: { color: error, fontSize: 13, lineHeight: 20 }, body: { color: colors.muted, fontSize: 14, lineHeight: 22 }, heading: { color: colors.ink, fontSize: 20, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 }, choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, choice: { minHeight: 44, paddingHorizontal: 14, borderRadius: 13, backgroundColor: surface, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 }, choiceSelected: { backgroundColor: colors.primary, borderColor: colors.primary }, choiceText: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  empty: { alignItems: 'center', paddingHorizontal: 25, paddingVertical: 32, gap: 13 }, card: { backgroundColor: surface, borderWidth: 1, borderColor: colors.line, borderRadius: 17, padding: 17 },
  });
}
export const u = createUiStyles(colors);


const SectionContext = createContext(null);
/** Keep headers reachable and retain mounted inputs while their space is released. */
export function SectionLayout({ language = 'en', revealKey, showControls = true, children }) {
  const [state, setState] = useState({ sections: {} });
  const lastReveal = useRef(revealKey);
  useEffect(() => {
    if (lastReveal.current !== revealKey) { lastReveal.current = revealKey; setState(sectionLayout.setAll(false)); }
  }, [revealKey]);
  const { colors } = useAppearance();
  const zh = language === 'zh';
  return <SectionContext.Provider value={{ state, setState, language }}>
    <View style={{ flex: 1, minHeight: 0 }}>
      {showControls && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'flex-end', marginHorizontal: 16, marginBottom: 4, borderRadius: 12, backgroundColor: colors.surfaceRaised, overflow: 'hidden' }}>
        {[true, false].map(collapsed => <Pressable key={String(collapsed)} accessibilityRole="button"
          onPress={() => { if (collapsed) Keyboard.dismiss(); setState(sectionLayout.setAll(collapsed)); }}
          style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, backgroundColor: pressed ? colors.primarySoft : 'transparent', opacity: pressed ? 0.7 : 1 })}>
          <Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18, fontWeight: '600' }}>{collapsed ? (zh ? '全部收起' : 'Minimize all') : (zh ? '全部展开' : 'Expand all')}</Text>
        </Pressable>)}
      </View>}
      {children}
    </View>
  </SectionContext.Provider>;
}
/** Global actions can live inside a header sheet or the calendar toolbox. */
export function SectionLayoutActions({ onApplied, disabled = false, title }) {
  const context = useContext(SectionContext);
  const { colors } = useAppearance();
  if (!context) return null;
  const zh = context.language === 'zh';
  return <View style={{ gap: 12 }}>
    {!!title && <Text accessibilityRole="header" style={{ color: colors.ink, fontSize: 16, lineHeight: 23, fontWeight: '600' }}>{title}</Text>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {[true, false].map(collapsed => <Pressable key={String(collapsed)} accessibilityRole="button"
      accessibilityState={{ disabled }} disabled={disabled}
      onPress={() => {
        if (disabled) return;
        if (collapsed) Keyboard.dismiss();
        context.setState(sectionLayout.setAll(collapsed));
        onApplied?.();
      }}
      style={({ pressed }) => ({ flexGrow: 1, flexBasis: '45%', minWidth: 0, minHeight: 48, borderWidth: 1, borderColor: colors.line,
        borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, justifyContent: 'center', alignItems: 'center',
        backgroundColor: pressed ? colors.primarySoft : colors.surface, opacity: disabled ? 0.5 : 1 })}>
      <Text style={{ color: colors.primary, fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' }}>{collapsed ? (zh ? '全部收起' : 'Minimize all') : (zh ? '全部展开' : 'Expand all')}</Text>
    </Pressable>)}
    </View>
  </View>;
}
export function SectionLayoutMenu({ disabled = false }) {
  const context = useContext(SectionContext);
  const [open, setOpen] = useState(false);
  const { colors } = useAppearance();
  if (!context) return null;
  const zh = context.language === 'zh', title = zh ? '屏幕布局' : 'Screen layout';
  return <>
    <IconButton icon={LayoutGrid} label={title} color={colors.muted} disabled={disabled} onPress={() => setOpen(true)} />
    <Sheet title={title} closeLabel={zh ? '关闭' : 'Close'} visible={open} busy={disabled} onClose={() => { if (!disabled) setOpen(false); }}>
      <View style={{ paddingHorizontal: 20, paddingBottom: 24, gap: 16 }}>
        <Text style={{ color: colors.muted, fontSize: 14, lineHeight: 22 }}>{zh ? '选择显示的内容。收起后，可点击各区域标题重新展开。' : 'Choose how much to see. Tap any section heading to bring its contents back.'}</Text>
        <SectionLayoutActions disabled={disabled} onApplied={() => setOpen(false)} />
      </View>
    </Sheet>
  </>;
}
export function CollapsibleSection({ id, title, children, defaultCollapsed = false, style }) {
  const context = useContext(SectionContext);
  const [local, setLocal] = useState({ sections: {} });
  const { colors } = useAppearance();
  const { state, setState, language } = context || { state: local, setState: setLocal };
  const collapsed = sectionLayout.isCollapsed(state, id, defaultCollapsed);
  const action = language === 'zh' ? (collapsed ? '展开' : '收起') : (collapsed ? 'Expand' : 'Minimize');
  const Icon = collapsed ? ChevronDown : ChevronUp;
  return <View style={style}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${action} ${title}`} accessibilityState={{ expanded: !collapsed }}
      onPress={() => { if (!collapsed) Keyboard.dismiss(); setState(previous => sectionLayout.toggleSection(previous, id, defaultCollapsed)); }}
      style={({ pressed }) => ({ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, fontWeight: '600', lineHeight: 23 }}>{title}</Text>
      <Icon size={18} color={collapsed ? colors.primary : colors.muted} />
    </Pressable>
    <View style={collapsed ? { display: 'none' } : undefined} accessibilityElementsHidden={collapsed}
      importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}>{children}</View>
  </View>;
}
