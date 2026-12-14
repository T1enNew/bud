import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type LayoutChangeEvent,
  type TextInputProps,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Icon, type IconName } from '@/components/Icon';
import { useToast } from '@/components/Toast';
import { cheer, goBack, IconButton, Press, tap } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { callName } from '@/lib/format';
import { openWeb } from '@/lib/help';
import { colors, fonts, gutter, radius, shadow } from '@/theme';

type Mode = 'login' | 'register';

/** Only paths inside the app, so a link cannot send someone off to another site after signing in. */
function safeNext(next?: string) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/';
}

function passwordStrength(pw: string): { level: 0 | 1 | 2 | 3; label: string } {
  if (!pw) return { level: 0, label: '' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10 || (/[A-Z]/.test(pw) && /[0-9]/.test(pw))) score += 1;
  if (/[^A-Za-z0-9]/.test(pw) && pw.length >= 8) score += 1;
  if (score <= 1) return { level: 1, label: 'Cơ bản' };
  if (score === 2) return { level: 2, label: 'Khá tốt' };
  return { level: 3, label: 'Mạnh' };
}

function buzzError() {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

type InputRef = ComponentRef<typeof TextInput>;

interface AuthInputProps {
  label: string;
  icon: IconName;
  required?: boolean;
  inputRef?: RefObject<InputRef | null>;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  keyboardType?: TextInputProps['keyboardType'];
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
  autoCapitalize?: TextInputProps['autoCapitalize'];
  autoCorrect?: boolean;
  secureTextEntry?: boolean;
  returnKeyType?: TextInputProps['returnKeyType'];
  onSubmitEditing?: () => void;
  rightSlot?: ReactNode;
}

function AuthInput({
  label,
  icon,
  required = true,
  inputRef,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  autoComplete,
  textContentType,
  autoCapitalize = 'none',
  autoCorrect = false,
  secureTextEntry = false,
  returnKeyType = 'next',
  onSubmitEditing,
  rightSlot,
}: AuthInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>
        {label}
        {required ? <Text style={s.req}> *</Text> : null}
      </Text>
      <View style={[s.inputWrap, focused && s.inputWrapFocused]}>
        <View style={s.inputIcon}>
          <Icon name={icon} size={18} color={focused ? colors.green : colors.ink4} />
        </View>
        <TextInput
          ref={inputRef}
          style={[s.input, Boolean(rightSlot) && s.inputWithRight]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.ink4}
          keyboardType={keyboardType}
          autoComplete={autoComplete}
          textContentType={textContentType}
          autoCapitalize={autoCapitalize}
          autoCorrect={autoCorrect}
          secureTextEntry={secureTextEntry}
          returnKeyType={returnKeyType}
          blurOnSubmit={returnKeyType === 'go'}
          onSubmitEditing={onSubmitEditing}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          selectionColor={colors.green}
        />
        {rightSlot}
      </View>
    </View>
  );
}

/**
 * Đăng nhập / Đăng ký — smooth native iOS & Android modal auth experience.
 *
 * Switches between Login and Register in-place (no route remount flash) with
 * a spring sliding segmented tab pill, smooth animated "Họ và tên" reveal,
 * haptic feedback, error shake, password strength bar, and keyboard chaining.
 */
export function AuthForm({ mode: initialMode }: { mode: Mode }) {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ next?: string }>();
  const next = safeNext(params.next);
  const { login, register } = useAuth();
  const toast = useToast();

  const [mode, setMode] = useState<Mode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tabWidth, setTabWidth] = useState(0);

  const nameRef = useRef<InputRef>(null);
  const emailRef = useRef<InputRef>(null);
  const passRef = useRef<InputRef>(null);

  // 0 = login, 1 = register
  const modeAnim = useRef(new Animated.Value(initialMode === 'register' ? 1 : 0)).current;
  const enterAnim = useRef(new Animated.Value(0)).current;
  const swayAnim = useRef(new Animated.Value(0)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;
  const strengthAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // Smooth screen entrance + gentle living botanical sway on the emblem.
  useEffect(() => {
    Animated.timing(enterAnim, {
      toValue: 1,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(swayAnim, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(swayAnim, {
          toValue: -1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [enterAnim, swayAnim]);

  // Drive sliding pill, heading crossfade, and "Họ và tên" reveal from one value.
  useEffect(() => {
    Animated.timing(modeAnim, {
      toValue: mode === 'register' ? 1 : 0,
      duration: 340,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: false,
    }).start();
  }, [mode, modeAnim]);

  const showStrength = mode === 'register' && password.length > 0;
  useEffect(() => {
    Animated.timing(strengthAnim, {
      toValue: showStrength ? 1 : 0,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [showStrength, strengthAnim]);

  function switchMode(target: Mode) {
    if (target === mode || busy) return;
    tap();
    setError('');
    setMode(target);
  }

  function triggerError(msg: string) {
    setError(msg);
    buzzError();
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: -7, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 7, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -5, duration: 55, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 4, duration: 50, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 45, useNativeDriver: true }),
    ]).start();
  }

  async function submit() {
    setError('');
    const cleanEmail = email.trim().toLowerCase();
    if (mode === 'register' && name.trim().length < 2) {
      nameRef.current?.focus();
      return triggerError('Nhập họ và tên của bạn.');
    }
    if (!cleanEmail || !password) return triggerError('Vui lòng điền đầy đủ thông tin.');
    if (!/\S+@\S+\.\S+/.test(cleanEmail)) {
      emailRef.current?.focus();
      return triggerError('Email không đúng định dạng.');
    }
    if (mode === 'register' && password.length < 6) {
      passRef.current?.focus();
      return triggerError('Mật khẩu phải có ít nhất 6 ký tự.');
    }

    setBusy(true);
    try {
      const user =
        mode === 'login'
          ? await login(cleanEmail, password)
          : await register(name.trim(), cleanEmail, password);
      cheer();
      toast(
        mode === 'login'
          ? `Chào ${callName(user.name) || 'bạn'}!`
          : 'Tạo tài khoản thành công. Chào mừng tới Bud!',
        'success',
      );
      router.dismissTo(next as never);
    } catch (err: any) {
      triggerError(err?.message || (mode === 'login' ? 'Đăng nhập thất bại.' : 'Đăng ký thất bại.'));
      setBusy(false);
    }
  }

  const isRegister = mode === 'register';
  const strength = passwordStrength(password);

  // Derived smooth animations
  const pillHalf = Math.max(0, (tabWidth - 8) / 2);
  const sliderTranslateX = modeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, pillHalf],
  });

  const nameMaxHeight = modeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 92],
  });
  const nameOpacity = modeAnim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0, 0, 1],
  });
  const nameTranslateY = modeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-10, 0],
  });

  const loginHeadOpacity = modeAnim.interpolate({
    inputRange: [0, 0.55],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });
  const loginHeadX = modeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -14],
  });
  const regHeadOpacity = modeAnim.interpolate({
    inputRange: [0.45, 1],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  });
  const regHeadX = modeAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [14, 0],
  });

  const strengthHeight = strengthAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 26],
  });

  const emblemRotate = swayAnim.interpolate({
    inputRange: [-1, 1],
    outputRange: ['-3deg', '3deg'],
  });
  const cardTranslateY = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [18, 0],
  });

  const onTabsLayout = (e: LayoutChangeEvent) => {
    setTabWidth(e.nativeEvent.layout.width);
  };

  return (
    <View style={s.root}>
      {/* Calm botanical background decoration */}
      <View pointerEvents="none" style={s.bgTopGlow} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 6 : 0}
        style={s.flex}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[
            s.scroll,
            {
              paddingTop: Math.max(insets.top, 12) + 6,
              paddingBottom: Math.max(insets.bottom, 16) + 24,
            },
          ]}
        >
          {/* Top close bar */}
          <View style={s.topRow}>
            <View style={s.brandPill}>
              <Icon name="sprout" size={16} color={colors.greenDark} />
              <Text style={s.brandPillText}>Bud</Text>
            </View>
            <IconButton icon="close" label="Đóng" boxed size={18} onPress={() => goBack('/')} />
          </View>

          <Animated.View
            style={[
              s.body,
              {
                opacity: enterAnim,
                transform: [{ translateY: cardTranslateY }],
              },
            ]}
          >
            {/* Living arched botanical crest */}
            <View style={s.crestWrap}>
              <View style={s.crestDome}>
                <Animated.View style={{ transform: [{ rotate: emblemRotate }] }}>
                  <Svg width={44} height={44} viewBox="0 0 44 44">
                    <Circle cx="32" cy="11" r="5" fill="#FDE6A4" opacity={0.85} />
                    <Path d="M22 36V19" stroke="#236B3A" strokeWidth={2.5} strokeLinecap="round" />
                    <Path
                      d="M22 23c0-7.5 5.6-12.4 12.4-11.6-.3 6.8-4.7 11.8-12.4 11.6Z"
                      fill="#7BC96F"
                      stroke="#236B3A"
                      strokeWidth={2}
                      strokeLinejoin="round"
                    />
                    <Path
                      d="M22 27c0-5.8-4.4-9.6-9.8-9 .2 5.3 3.6 9.2 9.8 9Z"
                      fill="#B7E4C7"
                      stroke="#236B3A"
                      strokeWidth={2}
                      strokeLinejoin="round"
                    />
                    <Path d="M13 36.5c4-1.5 14-1.5 18 0" stroke="#9C6B3B" strokeWidth={2.2} strokeLinecap="round" />
                  </Svg>
                </Animated.View>
              </View>
            </View>

            {/* Stacked crossfade title & subtitle (zero layout jump) */}
            <View style={s.headStack}>
              <Animated.View
                pointerEvents={isRegister ? 'none' : 'auto'}
                style={[
                  s.headLayer,
                  { opacity: loginHeadOpacity, transform: [{ translateX: loginHeadX }] },
                ]}
              >
                <Text style={s.title}>Chào mừng trở lại</Text>
                <Text style={s.subtitle}>Đăng nhập để chăm khu vườn và xem đơn hàng.</Text>
              </Animated.View>
              <Animated.View
                pointerEvents={isRegister ? 'auto' : 'none'}
                style={[
                  s.headLayer,
                  s.headLayerAbs,
                  { opacity: regHeadOpacity, transform: [{ translateX: regHeadX }] },
                ]}
              >
                <Text style={s.title}>Tạo tài khoản Bud</Text>
                <Text style={s.subtitle}>Miễn phí — bắt đầu vườn kỷ niệm cùng bé.</Text>
              </Animated.View>
            </View>

            {/* Main elevated form card */}
            <View style={s.card}>
              {/* Segmented tab bar with smooth sliding white pill */}
              <View style={s.tabs} onLayout={onTabsLayout} accessibilityRole="tablist">
                {tabWidth > 0 ? (
                  <Animated.View
                    pointerEvents="none"
                    style={[
                      s.tabSlider,
                      {
                        width: pillHalf,
                        transform: [{ translateX: sliderTranslateX }],
                      },
                    ]}
                  />
                ) : null}
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: !isRegister }}
                  style={s.tabBtn}
                  onPress={() => switchMode('login')}
                >
                  <Text style={[s.tabText, !isRegister && s.tabTextActive]}>Đăng nhập</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isRegister }}
                  style={s.tabBtn}
                  onPress={() => switchMode('register')}
                >
                  <Text style={[s.tabText, isRegister && s.tabTextActive]}>Đăng ký</Text>
                </Pressable>
              </View>

              {/* Smooth animated "Họ và tên" field (no sudden height snap) */}
              <Animated.View
                pointerEvents={isRegister ? 'auto' : 'none'}
                style={{
                  maxHeight: nameMaxHeight,
                  opacity: nameOpacity,
                  transform: [{ translateY: nameTranslateY }],
                  overflow: 'hidden',
                }}
              >
                <View style={s.nameInner}>
                  <AuthInput
                    label="Họ và tên"
                    icon="user"
                    inputRef={nameRef}
                    value={name}
                    onChangeText={setName}
                    placeholder="Nguyễn Văn A"
                    autoComplete="name"
                    textContentType="name"
                    autoCapitalize="words"
                    returnKeyType="next"
                    onSubmitEditing={() => emailRef.current?.focus()}
                  />
                </View>
              </Animated.View>

              <AuthInput
                label="Email"
                icon="mail"
                inputRef={emailRef}
                value={email}
                onChangeText={setEmail}
                placeholder="email@example.com"
                keyboardType="email-address"
                autoComplete="email"
                textContentType="emailAddress"
                returnKeyType="next"
                onSubmitEditing={() => passRef.current?.focus()}
              />

              <View>
                <AuthInput
                  label="Mật khẩu"
                  icon="lock"
                  inputRef={passRef}
                  value={password}
                  onChangeText={setPassword}
                  placeholder={isRegister ? 'Ít nhất 6 ký tự' : 'Nhập mật khẩu'}
                  secureTextEntry={!showPass}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  textContentType={isRegister ? 'newPassword' : 'password'}
                  returnKeyType="go"
                  onSubmitEditing={submit}
                  rightSlot={
                    <Pressable
                      onPress={() => {
                        tap();
                        setShowPass((v) => !v);
                      }}
                      hitSlop={6}
                      style={s.showBtn}
                      accessibilityLabel={showPass ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                    >
                      <Text style={s.showText}>{showPass ? 'Ẩn' : 'Hiện'}</Text>
                    </Pressable>
                  }
                />

                {/* Smooth password strength indicator on Register */}
                <Animated.View
                  pointerEvents="none"
                  style={{
                    height: strengthHeight,
                    opacity: strengthAnim,
                    overflow: 'hidden',
                  }}
                >
                  <View style={s.strengthRow}>
                    <View style={s.strengthBars}>
                      {[1, 2, 3].map((idx) => (
                        <View
                          key={idx}
                          style={[
                            s.strengthSeg,
                            strength.level >= idx &&
                              (strength.level === 1
                                ? s.strengthLow
                                : strength.level === 2
                                  ? s.strengthMid
                                  : s.strengthHigh),
                          ]}
                        />
                      ))}
                    </View>
                    <Text style={s.strengthLabel}>Độ mạnh: {strength.label}</Text>
                  </View>
                </Animated.View>
              </View>

              {/* Shaking error box */}
              {error ? (
                <Animated.View
                  accessibilityLiveRegion="polite"
                  style={[s.errorBox, { transform: [{ translateX: shakeAnim }] }]}
                >
                  <Icon name="warning" size={16} color={colors.bad} />
                  <Text style={s.errorText}>{error}</Text>
                </Animated.View>
              ) : null}

              {/* Tactile primary submit button */}
              <Press
                onPress={submit}
                disabled={busy}
                scaleTo={0.975}
                style={[s.submitBtn, busy && s.submitDisabled]}
              >
                {busy ? (
                  <View style={s.submitInner}>
                    <ActivityIndicator size="small" color={colors.white} />
                    <Text style={s.submitText}>
                      {isRegister ? 'Đang tạo tài khoản…' : 'Đang đăng nhập…'}
                    </Text>
                  </View>
                ) : (
                  <View style={s.submitInner}>
                    <Text style={s.submitText}>{isRegister ? 'Tạo tài khoản' : 'Đăng nhập'}</Text>
                    <Icon name="arrow-right" size={18} color={colors.white} />
                  </View>
                )}
              </Press>

              {/* Footer links */}
              {!isRegister ? (
                <Pressable onPress={() => openWeb('/contact')} style={s.secondaryLink}>
                  <Text style={s.secondaryLinkText}>Quên mật khẩu? Liên hệ Bud</Text>
                </Pressable>
              ) : (
                <View style={s.policyWrap}>
                  <Text style={s.policyText}>Khi tạo tài khoản, bạn đồng ý với </Text>
                  <Pressable onPress={() => openWeb('/privacy')} hitSlop={6}>
                    <Text style={s.policyLink}>chính sách bảo mật</Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Quick mode switch under card */}
            <View style={s.switchRow}>
              <Text style={s.switchMuted}>
                {isRegister ? 'Đã có tài khoản?' : 'Chưa có tài khoản?'}
              </Text>
              <Pressable
                onPress={() => switchMode(isRegister ? 'login' : 'register')}
                hitSlop={10}
                style={s.switchAction}
              >
                <Text style={s.switchActionText}>
                  {isRegister ? 'Đăng nhập ngay' : 'Tạo tài khoản miễn phí'}
                </Text>
              </Pressable>
            </View>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FAF8F2',
  },
  flex: {
    flex: 1,
  },
  bgTopGlow: {
    position: 'absolute',
    top: -120,
    left: -40,
    right: -40,
    height: 300,
    borderBottomLeftRadius: 180,
    borderBottomRightRadius: 180,
    backgroundColor: '#EAF5E7',
    opacity: 0.72,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: gutter + 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: '#E2E9DC',
    ...shadow.sm,
  },
  brandPillText: {
    fontFamily: fonts.display,
    fontSize: 16,
    color: colors.greenDark,
    lineHeight: 20,
  },
  body: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: 8,
  },
  crestWrap: {
    alignItems: 'center',
    marginBottom: 12,
  },
  crestDome: {
    width: 78,
    height: 82,
    borderTopLeftRadius: 42,
    borderTopRightRadius: 42,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    backgroundColor: '#F3F9EF',
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow.sm,
  },
  headStack: {
    position: 'relative',
    marginBottom: 18,
    minHeight: 62,
  },
  headLayer: {
    alignItems: 'center',
    gap: 4,
  },
  headLayerAbs: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 27,
    lineHeight: 33,
    color: colors.ink,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.body,
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.ink3,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: 26,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E6EBDF',
    gap: 14,
    ...shadow.md,
  },
  tabs: {
    position: 'relative',
    flexDirection: 'row',
    backgroundColor: '#F1F5EC',
    borderRadius: radius.pill,
    padding: 4,
    borderWidth: 1,
    borderColor: '#E2E8DA',
  },
  tabSlider: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    ...shadow.sm,
  },
  tabBtn: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
    zIndex: 1,
  },
  tabText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: colors.ink3,
  },
  tabTextActive: {
    color: colors.greenDark,
  },
  nameInner: {
    paddingBottom: 2,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.ink2,
  },
  req: {
    color: colors.bad,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: '#DCE4D5',
    backgroundColor: '#FCFDF9',
    paddingHorizontal: 14,
  },
  inputWrapFocused: {
    borderColor: colors.green,
    backgroundColor: colors.card,
  },
  inputIcon: {
    marginRight: 11,
  },
  input: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 15.5,
    color: colors.ink,
    paddingVertical: Platform.OS === 'ios' ? 13 : 10,
  },
  inputWithRight: {
    paddingRight: 8,
  },
  showBtn: {
    minHeight: 36,
    minWidth: 54,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#F1F5EC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  showText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    color: colors.ink2,
  },
  strengthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
  },
  strengthBars: {
    flex: 1,
    flexDirection: 'row',
    gap: 5,
  },
  strengthSeg: {
    flex: 1,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: '#E6ECE0',
  },
  strengthLow: {
    backgroundColor: '#E07A5F',
  },
  strengthMid: {
    backgroundColor: '#D99B26',
  },
  strengthHigh: {
    backgroundColor: colors.green,
  },
  strengthLabel: {
    fontFamily: fonts.semi,
    fontSize: 12,
    color: colors.ink3,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 13,
    backgroundColor: colors.badSoft,
    borderWidth: 1,
    borderColor: '#F6C3CC',
  },
  errorText: {
    flex: 1,
    fontFamily: fonts.semi,
    fontSize: 13.5,
    lineHeight: 19,
    color: '#A61B38',
  },
  submitBtn: {
    minHeight: 54,
    borderRadius: radius.pill,
    backgroundColor: '#246638',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
    ...shadow.md,
  },
  submitDisabled: {
    opacity: 0.72,
  },
  submitInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitText: {
    fontFamily: fonts.display,
    fontSize: 17,
    color: colors.white,
    letterSpacing: 0.2,
  },
  secondaryLink: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryLinkText: {
    fontFamily: fonts.semi,
    fontSize: 13.5,
    color: colors.greenDark,
  },
  policyWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 2,
  },
  policyText: {
    fontFamily: fonts.body,
    fontSize: 12.5,
    color: colors.ink3,
  },
  policyLink: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    color: colors.greenDark,
    textDecorationLine: 'underline',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: 14,
  },
  switchMuted: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink3,
  },
  switchAction: {
    minHeight: 40,
    justifyContent: 'center',
  },
  switchActionText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: colors.greenDark,
    textDecorationLine: 'underline',
  },
});
