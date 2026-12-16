import { VueQueryPlugin } from "@tanstack/vue-query";
import { createPinia } from "pinia";
import { createApp } from "vue";
import App from "./App.vue";
import { router } from "./router";
import "./style.css";

const app = createApp(App);
const pinia = createPinia();
app.use(pinia);
app.use(VueQueryPlugin);
app.use(router);
app.mount("#app");
