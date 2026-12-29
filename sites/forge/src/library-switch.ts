declare const __forgeLibrary: boolean;
declare const __libraryDestination: boolean;

export const libraryEnabled = typeof __forgeLibrary !== "undefined" && __forgeLibrary;
export const showDestination = typeof __libraryDestination !== "undefined" && __libraryDestination;
