/** react-native-web, plus the few pieces it leaves out that the phone screen uses. */
export * from 'react-native-web';

type AlertButton = { text?: string; style?: string; onPress?: () => void };

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    const text = message ? `${title}\n\n${message}` : title;
    const action = buttons?.find(button => button.style !== 'cancel');
    if (!buttons || buttons.length < 2) {
      window.alert(text);
      action?.onPress?.();
    } else if (window.confirm(text)) {
      action?.onPress?.();
    }
  },
};

export const PermissionsAndroid = { request: async () => 'granted' };

/** No hardware back button in a browser. */
export const BackHandler = {
  addEventListener: () => ({ remove: () => {} }),
};
