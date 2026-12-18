module.exports = {
  dependencies: {
    // CarPlay only. On Android this library registers a *navigation* app built on Car App Library
    // templates. Media apps use CarMediaService instead (see README, "Android Auto").
    'react-native-carplay': { platforms: { android: null } },
  },
};
