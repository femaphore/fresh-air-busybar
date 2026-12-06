/** Bar address, set at build time by busy-cli build --addr; localhost on the device itself. */
declare const __BUSY_ADDR__: string

/** A .anim file is a binary device asset; Vite returns its URL. */
declare module '*.anim' {
  const src: string
  export default src
}

/** A device input event. */
type BusyInputEvent =
  | {
      readonly key: 'encoder'
      readonly action: 'clockwise' | 'counterclockwise'
      readonly delta: 1 | -1
    }
  | {
      readonly key: 'ok' | 'start' | 'back'
      readonly action: 'press' | 'release' | 'short' | 'long' | 'repeat'
    }

/** Detaches the handler. The runtime may stop the app once nothing else keeps it alive. */
type BusyUnbind = () => void

/** Subscribe to device input; throws if a handler is already attached. */
declare function listen(
  type: 'input',
  handler: (event: BusyInputEvent) => void,
): BusyUnbind
