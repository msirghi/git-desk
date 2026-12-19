// Reef itself: its version and self-update, the release keys that sign updates, and starting
// it at login or from the system's own launchers.
export { autostartOn, autostartSupported, setStartAtLogin, setupLaunch } from './autostart.ts'
export {
  APP_DIR,
  APP_ENTRY,
  CHANNEL,
  PACKAGED,
  UI_DIR,
  VERSION,
  install,
  latestVersion,
  newer,
  releaseNotes,
} from './update.ts'
