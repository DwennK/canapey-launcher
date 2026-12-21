import { createApp } from "vue";
import App from "./App.vue";
import "./style.css";
import "./menus.css";
import "./settings.css";
import { startupMark } from "./lib/startup";
startupMark("entry");
if ('__CANAPEY_ASSIST__' in window) {
  document.documentElement.style.background = 'transparent';
  document.body.style.background = 'transparent';
  void import('./components/Assist.vue').then(({ default: Assist }) => createApp(Assist).mount('#app'));
} else createApp(App).mount("#app");
startupMark("mounted");
