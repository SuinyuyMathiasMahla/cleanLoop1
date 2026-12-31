import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** How much of the page the keyboard covers, above the phone's own bottom bar. */
export function useKeyboardHeight(bottomInset: number) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const ios = Platform.OS === 'ios';
    const shown = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', (e) =>
      // iOS counts the bottom bar in the keyboard's height, Android does not
      setHeight(Math.max(0, e.endCoordinates.height - (ios ? bottomInset : 0))),
    );
    const hidden = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () =>
      setHeight(0),
    );
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [bottomInset]);
  return height;
}
