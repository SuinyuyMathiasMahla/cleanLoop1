import { useRef } from 'react';
import { NativeScrollEvent, NativeSyntheticEvent, ScrollView, TextInput } from 'react-native';
import { useKeyboardHeight } from './useKeyboardHeight';

/** Room kept under the field being typed in, for its error line. */
const UNDER_FIELD = 36;

/**
 * Android no longer shrinks the page for the keyboard, so a page does it: `keyboard` is the room
 * to leave under it, and `scroll` goes on its ScrollView to bring the field being typed in above.
 */
export function useFieldInView(bottomInset: number) {
  const keyboard = useKeyboardHeight(bottomInset);
  const scroller = useRef<ScrollView>(null);
  const scrolled = useRef(0);

  function showField() {
    // Never in a browser, which does this itself and cannot tell which field it is
    if (!keyboard) return;
    const field = TextInput.State.currentlyFocusedInput();
    const page = scroller.current;
    if (!field || !page) return;
    page.getNativeScrollRef()?.measureInWindow((_x, top, _w, height) => {
      field.measureInWindow((_fx, y, _fw, tall) => {
        const over = y + tall + UNDER_FIELD - (top + height);
        const move = over > 0 ? Math.min(over, y - top) : 0;
        if (move > 0) page.scrollTo({ y: scrolled.current + move, animated: true });
      });
    });
  }

  return {
    keyboard,
    scroll: {
      ref: scroller,
      onLayout: showField,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        scrolled.current = e.nativeEvent.contentOffset.y;
      },
      scrollEventThrottle: 32,
      keyboardShouldPersistTaps: 'handled' as const,
    },
  };
}
