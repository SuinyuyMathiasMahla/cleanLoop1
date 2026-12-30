import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Press, Tip, useReducedMotion } from './core';
import { LANG_ART, THEME_ART } from './switchArt';
import { useTheme, useThemeStore } from '@/theme/theme';
import { motion } from '@/theme/tokens';
import { Lang, useLangStore, useT } from '@/i18n';
import { useAuthStore } from '@/store/authStore';
import { profileApi } from '@/services/api';

const xml = (art: string) =>
  `<svg viewBox="0 0 44 44" xmlns="http://www.w3.org/2000/svg">${art}</svg>`;

/** A round picture. When it changes, the new one rises over the old like a sun or moon. */
function Picture({ art, size = 44 }: { art: string; size?: number }) {
  const reduced = useReducedMotion();
  const [under, setUnder] = useState(art);
  const rise = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (art === under) return;
    if (reduced) return setUnder(art);
    rise.setValue(0);
    Animated.spring(rise, {
      toValue: 1,
      useNativeDriver: Platform.OS !== 'web',
      ...motion.spring,
    }).start(({ finished }) => finished && setUnder(art));
  }, [art, under, reduced, rise]);
  const box = { width: size, height: size, borderRadius: size / 2, overflow: 'hidden' } as const;
  return (
    <View style={box}>
      <SvgXml xml={xml(under)} width={size} height={size} />
      {art !== under ? (
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            {
              transform: [
                { translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [size, 0] }) },
              ],
            },
          ]}
        >
          <SvgXml xml={xml(art)} width={size} height={size} />
        </Animated.View>
      ) : null}
    </View>
  );
}

/** One round button: each tap moves to the next choice, and its name shows for a moment. */
function PictureButton({
  art,
  label,
  onPress,
}: {
  art: string;
  label: string;
  onPress: () => void;
}) {
  const [tip, setTip] = useState(false);
  const c = useTheme();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <View>
      <Press
        onPress={() => {
          onPress();
          setTip(true);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => setTip(false), 1600);
        }}
        onHoverIn={() => setTip(true)}
        onHoverOut={() => setTip(false)}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={[styles.round, { backgroundColor: c.surface2 }]}
      >
        <Picture art={art} />
      </Press>
      <Tip label={label} show={tip} />
    </View>
  );
}

/** The next language, on screen at once; the saved copy only steers push messages. */
export function useNextLang() {
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  const next: Lang = lang === 'en' ? 'fr' : 'en';
  return {
    lang,
    toggle: () => {
      setLang(next);
      if (useAuthStore.getState().user) profileApi.update({ language: next }).catch(() => {});
    },
  };
}

export function ThemeButton() {
  const tr = useT();
  const pref = useThemeStore((s) => s.pref);
  const cycle = useThemeStore((s) => s.cycle);
  return <PictureButton art={THEME_ART[pref]} label={tr.theme[pref]} onPress={cycle} />;
}

export function LangButton() {
  const tr = useT();
  const { lang, toggle } = useNextLang();
  return <PictureButton art={LANG_ART[lang]} label={tr.common.language} onPress={toggle} />;
}

/** The same pictures at the head of a settings row. */
export function ThemePicture() {
  return <Picture art={THEME_ART[useThemeStore((s) => s.pref)]} size={36} />;
}

export function LangPicture() {
  return <Picture art={LANG_ART[useLangStore((s) => s.lang)]} size={36} />;
}

const styles = StyleSheet.create({
  round: { width: 44, height: 44, borderRadius: 22 },
});
