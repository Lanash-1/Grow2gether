import { Platform, type KeyboardTypeOptions } from 'react-native';

/**
 * A keyboard for a number that may have decimals or be below zero. Each
 * platform names its nearest one differently.
 */
export const numberKeyboard: KeyboardTypeOptions = Platform.select<KeyboardTypeOptions>({
  ios: 'numbers-and-punctuation',
  android: 'numeric',
  default: 'decimal-pad',
});
