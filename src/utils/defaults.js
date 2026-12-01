export const defaultAppConfig = {
  theme: {
    primaryColor: "#1a237e",
    accentColor: "#ffd700",
    backgroundColor: "#faf9f6",
    textColor: "#1a1a1a",
    fontFamily: "Charis",
    borderRadius: 12,
  },
  featureToggles: {
    audioEnabled: true,
    playlistsEnabled: true,
    worshipModeEnabled: true,
    autoScrollEnabled: true,
  },
  homepage: {
    showRecentHymns: true,
    showFavorites: true,
    showFeatured: true,
    showCategories: true,
    showAnnouncements: true,
    featuredHymns: [1, 2, 3],
  },
  welcomePage: {
    welcomeMessage: "Welcome! Let every voice rise in praise.",
    title: "Nuer SDA Hymnal",
    subtitle: "Worship in your language",
    buttonLabel: "Open Hymnal",
    footerText: "Made with love by Bol Gatluak Thoan",
    buttonColor: "#1a237e",
    showAnimation: true,
    animationStyle: "fade",
    showWelcomePage: true,
    backgroundImageUrl: "",
    logoImageUrl: "",
  },
  aboutPage: {
    title: "About the Nuer SDA Hymnal",
    description: "A simple place to browse, read, and save Nuer hymns for worship.",
  },
  contactPage: {
    title: "Contact us",
    description: "For questions or feedback about the hymnal, please use the details below.",
    email: "",
    phone: "",
    website: "",
    address: "",
  },
  publicText: {},
};

export const defaultKeyboardConfig = {
  keyboardName: "Nuer Standard Keyboard",
  language: "nuer",
  version: 3,
  unicodeSupported: true,
  numberRow: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  rows: [["A", "B", "C", "D", "E"], ["K", "L", "TH", "NY", "NH"], ["M", "N", "T", "R", "Ɣ"], ["U", "W", "P", "O", "J"], ["Y", "G", "I", "Ö", "Ä"], ["Ɛ", "Ɔ", "ŋ", "DH"]],
  smallRows: [["a", "b", "c", "d", "e"], ["k", "l", "th", "ny", "nh"], ["m", "n", "t", "r", "ɣ"], ["u", "w", "p", "o", "j"], ["y", "g", "i", "ö", "ä"], ["ɛ", "ɔ", "ŋ", "dh"]],
  additionalLetters: {
    capital: ["Ä", "Ë", "Ë\u0331", "A\u0332", "E\u0332", "I\u0332", "O\u0332", "Ö", "Ɛ̈", "Ɔ̱", "Ɛ̲̈"],
    small: ["ä", "ë", "ë\u0331", "a\u0332", "e\u0332", "i\u0332", "o\u0332", "ö", "ɛ̈", "ɔ̱", "ɛ̲̈"],
  },
  specialKeys: {
    multiCharacterLetters: ["TH", "NY", "NH", "DH"],
    unicodeLetters: ["ŋ", "Ö", "ö", "Ä", "ä", "Ɛ", "ɛ", "Ɔ", "ɔ", "Ɣ", "ɣ", "Ë", "ë", "Ë\u0331", "ë\u0331", "Ɛ̈", "ɛ̈", "Ɔ̱", "ɔ̱", "Ɛ̲̈", "ɛ̲̈", "A\u0332", "a\u0332", "E\u0332", "e\u0332", "I\u0332", "i\u0332", "O\u0332", "o\u0332"],
    punctuationKeys: [".", ",", "?", "!", "'", "\"", ":", ";", "-", "(", ")", "@", "#", "&", "/"],
  },
  theme: { backgroundColor: "#121826", keyColor: "#1a237e", keyTextColor: "#ffffff", accentColor: "#ffd700", borderRadius: 12, fontFamily: "Charis" },
  behavior: { supportsOffline: true, predictiveText: false, autoCapitalize: true, longPressEnabled: true, soundEnabled: false, vibrationEnabled: true },
};

export function withConfigDefaults(value = {}) {
  return {
    ...defaultAppConfig,
    ...value,
    theme: { ...defaultAppConfig.theme, ...(value.theme || {}) },
    featureToggles: { ...defaultAppConfig.featureToggles, ...(value.featureToggles || {}) },
    homepage: { ...defaultAppConfig.homepage, ...(value.homepage || {}) },
    welcomePage: { ...defaultAppConfig.welcomePage, ...(value.welcomePage || {}) },
    aboutPage: { ...defaultAppConfig.aboutPage, ...(value.aboutPage || {}) },
    contactPage: { ...defaultAppConfig.contactPage, ...(value.contactPage || {}) },
    publicText: { ...defaultAppConfig.publicText, ...(value.publicText || {}) },
  };
}
