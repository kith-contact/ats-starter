// kith.config.json, read and checked by the plugin in vite.config.ts.
declare module "virtual:kith-config" {
  const config: import("../config.mjs").KithConfig;
  export default config;
}
