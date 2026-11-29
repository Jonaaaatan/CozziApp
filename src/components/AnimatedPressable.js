import React, { useEffect, useRef } from 'react';
import { Animated, Platform, Pressable } from 'react-native';
import { useReducedMotionPreference } from '../context/ReducedMotionContext';

const NativeAnimatedPressable = Animated.createAnimatedComponent(Pressable);

export default function AnimatedPressable({
  children,
  disabled = false,
  onPressIn,
  onPressOut,
  style,
  ...props
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const reduceMotion = useReducedMotionPreference();
  useEffect(() => {
    if (reduceMotion) {
      scale.stopAnimation();
      scale.setValue(1);
    }
  }, [reduceMotion, scale]);

  const animateScale = (toValue) => {
    if (reduceMotion || disabled) {
      scale.setValue(1);
      return;
    }
    Animated.spring(scale, {
      toValue,
      speed: 30,
      bounciness: 3,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  return (
    <NativeAnimatedPressable
      {...props}
      disabled={disabled}
      onPressIn={(event) => {
        animateScale(0.97);
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        animateScale(1);
        onPressOut?.(event);
      }}
      style={[style, { transform: [{ scale }] }]}
    >
      {children}
    </NativeAnimatedPressable>
  );
}
