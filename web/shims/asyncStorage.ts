/** Browser stand-in for AsyncStorage, kept in localStorage under a prefix. */
const PREFIX = 'qurandrive:';

const AsyncStorage = {
  getItem: async (key: string) => localStorage.getItem(PREFIX + key),
  setItem: async (key: string, value: string) =>
    localStorage.setItem(PREFIX + key, value),
  removeItem: async (key: string) => localStorage.removeItem(PREFIX + key),
  clear: async () =>
    Object.keys(localStorage)
      .filter(key => key.startsWith(PREFIX))
      .forEach(key => localStorage.removeItem(key)),
};

export default AsyncStorage;
