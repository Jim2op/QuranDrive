import CarPlay

/// Connects the car's screen to react-native-carplay. The templates are in src/car/register.ios.ts.
class CarSceneDelegate: UIResponder, CPTemplateApplicationSceneDelegate {
  // Audio apps get this variant, without a window. The one with a window is for navigation apps.
  func templateApplicationScene(
    _ templateApplicationScene: CPTemplateApplicationScene,
    didConnect interfaceController: CPInterfaceController
  ) {
    RNCarPlay.connect(with: interfaceController, window: templateApplicationScene.carWindow)
  }

  func templateApplicationScene(
    _ templateApplicationScene: CPTemplateApplicationScene,
    didDisconnectInterfaceController interfaceController: CPInterfaceController
  ) {
    RNCarPlay.disconnect()
  }
}
