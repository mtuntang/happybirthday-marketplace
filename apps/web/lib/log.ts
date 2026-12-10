/** A structured log line: flat, primitives only, so a card or an email cannot be passed in by accident. */
export type LogFields = Record<string, string | number | boolean | null | undefined>;
export type Logger = (fields: LogFields) => void;

/** One JSON object per line on stdout, for whatever collects the server's logs. */
export const logEvent: Logger = (fields) => console.log(JSON.stringify({ ts: new Date().toISOString(), ...fields }));
