import '@fontsource/orbitron/500.css';
import '@fontsource/orbitron/700.css';
import '@fontsource/orbitron/900.css';
import '@fontsource/share-tech-mono/400.css';
import './ui/styles/base.css';
import { startApp } from './ui/app';
import { registerOfflineSupport } from './ui/appUpdate';

startApp(document.getElementById('app')!);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  registerOfflineSupport();
}
