// Browser entry point. Mirrors the full named surface of ./index so bundlers
// resolving the "browser" condition see exactly the same API, and keeps the
// historical default export.
//
// BGG serves no CORS headers, so a browser bundle cannot call the API directly.
// Point the client at a proxy you control via the `baseUrl` option — see the
// "Browser & CORS" section of the README.
export * from './index';

export { BggClient as default } from './master';
