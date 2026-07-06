import '@quasar/extras/material-icons/material-icons.css';
import '@quasar/extras/roboto-font/roboto-font.css';
import { Dark, Quasar } from 'quasar';
import 'quasar/dist/quasar.css';
import { createApp } from 'vue';
import App from './main.vue';

const app = createApp(App);
app.use(Quasar, {});
app.mount('#app');
Dark.set(true);
