// Stands in for analytics and error reporting: the demo must never report to Penn Labs.
export const initialize = () => undefined
export const set = () => undefined
export const pageview = () => undefined
export const event = () => undefined
export const exception = () => undefined
export const init = () => undefined
export const captureException = () => undefined
export const captureMessage = () => undefined
export default { initialize, set, pageview, event, exception }
