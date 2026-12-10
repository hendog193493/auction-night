import '@fontsource/big-shoulders-display/latin-700';
import '@fontsource/big-shoulders-display/latin-800';
import '@fontsource/big-shoulders-display/latin-900';
import '@fontsource/libre-franklin/latin-400';
import '@fontsource/libre-franklin/latin-600';
import '@fontsource/libre-franklin/latin-700';
import './styles/main.css';
import { registerSW } from 'virtual:pwa-register';
import { createFakeStore } from './contracts';
import { mountApp } from './ui/app';
import { DEV_VIEWS } from './ui/dev-views';

const devView = import.meta.env.DEV ? new URLSearchParams(location.search).get('view') : null;
const store = devView && DEV_VIEWS[devView] ? createFakeStore(DEV_VIEWS[devView]) : undefined;

// Dev only: lets a browser session drive the fake store.
if (import.meta.env.DEV) Object.assign(window, { devStore: store });
mountApp(document.getElementById('app')!, document.getElementById('live')!, { store });
registerSW({ immediate: true });
