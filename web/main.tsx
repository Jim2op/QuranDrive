import React from 'react';
import { AppRegistry, ScrollView, StyleSheet, Text, View } from 'react-native';
import App from '../src/ui/App';
import { playbackService } from '../src/player/service';
import { CarDisplay } from './CarDisplay';
import { DebugPanel } from './DebugPanel';

// Same start-up as index.js: transport events are handled whether or not any screen is open.
playbackService();

function Workbench() {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <View style={styles.column}>
        <Text style={styles.label}>Phone</Text>
        <View style={styles.phone}>
          <App />
        </View>
      </View>
      <View style={styles.column}>
        <Text style={styles.label}>
          Car display (CarPlay / Android Auto stand-in)
        </Text>
        <CarDisplay />
        <DebugPanel />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 32,
    padding: 24,
    justifyContent: 'center',
    backgroundColor: '#3A3A3C',
    minHeight: '100%',
  },
  column: { gap: 12 },
  label: { color: '#ddd', fontSize: 15, fontWeight: '700' },
  phone: {
    width: 390,
    height: 800,
    borderRadius: 40,
    borderWidth: 10,
    borderColor: '#1C1C1E',
    overflow: 'hidden',
    backgroundColor: '#000',
  },
});

AppRegistry.registerComponent('QuranDrive', () => Workbench);
AppRegistry.runApplication('QuranDrive', {
  rootTag: document.getElementById('root'),
});
