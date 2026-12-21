import createCore, * as api from "./src/index";
const sdk = Object.freeze({ ...api, default: createCore, createCore });
globalThis.YGOOCGCoreSDK = sdk;
export * from "./src/index";
export default createCore;
