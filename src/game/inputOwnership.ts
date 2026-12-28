import type { InputSnapshot } from './input';

/** Screens that can take the controls away from the world. Dialogue and the tutorial pop-up count only while they are drawn. */
export interface InputOwnershipState {
  phase: string;
  activeStoryBeatModalId: string | null;
  tutorialActive: boolean;
  tutorialPopupOpen: boolean;
  pvpActive: boolean;
  activePanel: string | null;
  pvpLobbyOpen: boolean;
}

export function screenOwnsInput(state: InputOwnershipState): boolean {
  const storyDialogueOpen = state.phase === 'playing' && Boolean(state.activeStoryBeatModalId);
  const tutorialPopupOpen =
    state.phase === 'playing' &&
    !state.pvpActive &&
    state.tutorialActive &&
    state.tutorialPopupOpen;
  const sidePanelOpen = Boolean(state.activePanel);
  const pvpLobbyOpen = state.pvpLobbyOpen;
  return storyDialogueOpen || tutorialPopupOpen || sidePanelOpen || pvpLobbyOpen;
}

/** World input while a screen owns the controls. Gravity still runs; the player does not walk, look, jump or latch. */
export const NEUTRAL_INPUT: InputSnapshot = {
  moveX: 0,
  moveZ: 0,
  sprint: false,
  jumpJustPressed: false,
  jumpHeld: false,
  interactJustPressed: false,
  ultimateJustPressed: false,
  combatJustPressed: false,
  dodgeJustPressed: false,
  attackJustPressed: false,
  heavyJustPressed: false,
  blockHeld: false,
  blockJustPressed: false,
  power1JustPressed: false,
  power2JustPressed: false,
  teamComboJustPressed: false,
  power1Held: false,
  power2Held: false,
  teamComboHeld: false,
  aimToggleJustPressed: false,
  gamepadAimToggleJustPressed: false,
  pauseJustPressed: false,
  menuMapJustPressed: false,
  targetCyclePrevJustPressed: false,
  targetCycleNextJustPressed: false,
  swapCrewIndexJustPressed: null,
  orbitDeltaX: 0,
  orbitDeltaY: 0,
  cameraRotateX: 0,
  bracketRotateX: 0,
  zoomDelta: 0,
  pointerNdcX: 0,
  pointerNdcY: 0,
  pointerOverCanvas: false,
  gearCycleJustPressed: false,
  gearResetJustPressed: false,
  gomuGrappleHeld: false,
  gomuGrappleJustPressed: false,
  gomuAimHeld: false,
  gomuFireHeld: false,
  gomuFireJustPressed: false,
  gomuFireJustReleased: false,
  gomuLeftArmHeld: false,
  gomuLeftArmJustPressed: false,
  gomuLeftArmJustReleased: false,
  gomuRightArmHeld: false,
  gomuRightArmJustPressed: false,
  gomuRightArmJustReleased: false,
  lookStickX: 0,
  lookStickY: 0,
  jumpJustReleased: false,
  sailUpJustPressed: false,
  sailDownJustPressed: false,
  navalAimHeld: false,
  navalFireJustPressed: false,
  mortarToggleJustPressed: false,
  swivelJustPressed: false,
  cycleNavalWeaponJustPressed: false,
  spyglassToggleJustPressed: false,
};
