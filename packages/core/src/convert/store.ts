import { createStore } from "../store";

export interface ConvertState {
  enabled: false;
}

export function createConvertStore() {
  return createStore<ConvertState>({ enabled: false });
}
