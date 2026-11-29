import { LayoutAnimation, Platform, UIManager } from 'react-native';

export function animateListLayout(reduceMotion) {
  if (reduceMotion || Platform.OS === 'web') return;
  if (
    Platform.OS === 'android'
    && UIManager.setLayoutAnimationEnabledExperimental
  ) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
  LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
}
