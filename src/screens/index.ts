import type { ComponentType } from "react";
import type { Screen } from "../store";
import { Analytics } from "./Analytics";
import { BeanEdit } from "./BeanEdit";
import { Bags } from "./Bags";
import { Beans } from "./Beans";
import { Devices } from "./Devices";
import { BrewDetail } from "./BrewDetail";
import { BrewEdit } from "./BrewEdit";
import { Brews } from "./Brews";
import { DeviceSetup } from "./DeviceSetup";
import { FinishRoast } from "./FinishRoast";
import { Home } from "./Home";
import { Insights as Learn } from "../concepts/Insights";
import { LiveRoast } from "./LiveRoast";
import { NewRoast } from "./NewRoast";
import { Onboarding } from "./Onboarding";
import { Passport } from "./Passport";
import { Profile } from "./Profile";
import { RoastDetail } from "./RoastDetail";
import { RoastEdit } from "./RoastEdit";
import { Share } from "./Share";

/**
 * Screens register here as they're ported; App falls back to Home for
 * anything missing so every commit stays runnable.
 */
export const SCREENS: Partial<Record<Screen, ComponentType>> = {
  onboard: Onboarding,
  home: Home,
  bags: Bags,
  learn: Learn,
  live: LiveRoast,
  post: FinishRoast,
  detail: RoastDetail,
  setup: NewRoast,
  devices: Devices,
  device: DeviceSetup,
  analytics: Analytics,
  passport: Passport,
  share: Share,
  profile: Profile,
  beans: Beans,
  bean: BeanEdit,
  roastEdit: RoastEdit,
  brews: Brews,
  brew: BrewDetail,
  brewEdit: BrewEdit,
};
