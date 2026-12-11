// Worker entry. Only the default fetch handler is exported.
// Named exports (FIXED_USER_ID, resetMemoryState, isAllowedOrigin) live in
// app.ts. workerd rejects a non-handler named export on the entry module
// ("Incorrect type for map entry"), which stops `wrangler dev` and would
// stop the deployed Worker. Tests import those symbols from app.ts.

export { default } from './app.ts'
