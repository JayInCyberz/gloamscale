import { shallowRef } from "vue";
/** which one "Why it works" explains; the planner's button sets it */
export const whose = shallowRef<"guide" | "mine">("guide");
