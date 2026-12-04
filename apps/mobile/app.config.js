// app.json plus what needs a value from the environment: the Google Maps key built into the app.
module.exports = ({ config }) => {
  const key = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY;
  if (!key) return config;
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ["react-native-maps", { androidGoogleMapsApiKey: key, iosGoogleMapsApiKey: key }]],
  };
};
