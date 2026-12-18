import { AppRegistry } from 'react-native';
import TrackPlayer from 'react-native-track-player';
import App from './src/ui/App';
import { name as appName } from './app.json';
import { registerCar } from './src/car/register';
import { playbackService } from './src/player/service';

// The car can launch the app without the phone UI, so nothing the car needs may live in a component.
AppRegistry.registerComponent(appName, () => App);
TrackPlayer.registerPlaybackService(() => playbackService);
registerCar();
