import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

interface WaveLogoProps {
  size?: number;
}

/**
 * Displays the handcrafted organic wave emblem inside a circular frame.
 * Uses the same raster asset as the launcher icon so brand identity is identical everywhere.
 */
export const WaveLogo: React.FC<WaveLogoProps> = ({ size = 28 }) => {
  return (
    <View
      style={[
        styles.wrap,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      <Image
        source={require('../../assets/icon.png')}
        style={{
          width: size * 1.18,
          height: size * 1.18,
        }}
        resizeMode="cover"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
