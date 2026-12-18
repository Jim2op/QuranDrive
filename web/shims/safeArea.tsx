import React from 'react';
import { View, type ViewProps } from 'react-native';

/** The phone frame on the page has no notch, so safe areas are plain views. */
export const SafeAreaProvider = ({
  children,
}: {
  children?: React.ReactNode;
}) => <>{children}</>;
export const SafeAreaView = (props: ViewProps) => <View {...props} />;
