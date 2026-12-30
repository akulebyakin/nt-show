// Is this the built program (not `npm start`)?
// In its own file without imports, so files that index.ts loads before its own code runs already get the right value.
export const isProd: boolean = process.env.NODE_ENV === "production" || !/[\\/]electron/.exec(process.execPath)
