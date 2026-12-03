/** C0 control characters XML 1.0 forbids (tab, LF and CR are allowed). BGG sometimes emits them. */
export const CONTROL_CHARS = /[\x00-\x08\x0B\x0C\x0E-\x1F]/g;
