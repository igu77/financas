import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'br.com.horizontedesaldos.app',
  appName: 'Horizonte de Saldos',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
    backgroundColor: '#111315',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#111315',
    },
  },
};

export default config;
