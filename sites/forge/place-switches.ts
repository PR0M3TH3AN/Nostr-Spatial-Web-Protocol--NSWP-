// What our own places may hold when their light is made: the Library's many models and the survey van in the guard quarters' yard.
// Imported before anything that reads them.
const page = globalThis as Record<string, unknown>;
for (const name of ["__forgeLibrary", "__readSurveyVan", "__surveyVan"]) page[name] ??= true;
export {};
